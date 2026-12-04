/**
 * 【目标笔记】: what the user wants, kept per chat and put in front of the model on every request.
 *
 * A long chat is compacted into a model-written summary, and that summary drops things:
 * the goal the user set an hour ago, the approach they rejected, the constraint they gave
 * once. After that the chat guesses, and it rarely asks. This module keeps those facts
 * outside the conversation, one small JSON document per chat:
 *
 * - **items**: goals, requirements and constraints, the user's ideas, decisions made, and
 *   questions still to ask. The chat writes them with the `goal_note` tool (or a human from
 *   the panel); a goal can be marked done.
 * - **said**: the user's own latest messages, recorded automatically (not curated), so a
 *   chat that was just compacted or renewed can read what the user actually wrote.
 *
 * The items are rendered into a runtime-context contribution ({@link noteContextText}).
 * DSH sends runtime context as a `<system-reminder>` user message only when its text
 * changes, and sends it again after a compaction removed it, so the note costs nothing on
 * an unchanged turn, keeps the prompt cache, and survives every compaction. The `said`
 * list changes every turn, so it is deliberately not in that text: it is re-posted only
 * after a compaction and when a chat is renewed ({@link saidText}).
 *
 * One file per chat under `<boardDir>/goals/<session>.json`, written through a temp file.
 * Reads are synchronous and cached: the context provider is called on every request and
 * must not wait.
 *
 * @module host-router/goals
 */

import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** What one entry of the note is. */
export type GoalKind = 'goal' | 'constraint' | 'idea' | 'decision' | 'question'

/** Every kind, in the order the note lists them. */
export const GOAL_KINDS: readonly GoalKind[] = ['goal', 'constraint', 'idea', 'decision', 'question']

/** Heading of each kind in the rendered note. */
export const KIND_LABEL: Record<GoalKind, string> = {
  goal: '目标',
  constraint: '要求和约束（用户说过要怎样、不要怎样）',
  idea: '用户的想法',
  decision: '已经定下的决定',
  question: '还没问清、要找机会问用户的',
}

/** Who wrote an entry. */
export type GoalAuthor = 'chat' | 'human'

/** One entry of the note. */
export interface GoalItem {
  readonly id: string
  readonly kind: GoalKind
  readonly text: string
  readonly at: string
  readonly by: GoalAuthor
  /** A goal reached, or a question answered: kept short in the note, not as an open item. */
  readonly done?: boolean
  readonly doneAt?: string
}

/** One message the user typed in the chat. */
export interface SaidEntry {
  readonly at: string
  readonly text: string
}

/** The whole note of one chat, as persisted. */
export interface ChatNote {
  readonly version: 1
  readonly items: readonly GoalItem[]
  readonly said: readonly SaidEntry[]
  /** Chat this note was carried over from by 「更新」. */
  readonly from?: string
}

/** Limits that keep the note (and every request that carries it) small. */
export const GOAL_ITEM_LIMIT = 60
export const GOAL_TEXT_LIMIT = 400
export const SAID_LIMIT = 12
export const SAID_TEXT_LIMIT = 600
/** Finished goals the note still shows (newest), so the chat knows what was already reached. */
export const DONE_SHOWN = 5

const EMPTY: ChatNote = { version: 1, items: [], said: [] }

/** Collapse whitespace and cut to a length. */
function clip(text: string, limit: number): string {
  const flat = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat
}

/** One line for the rendered note. */
function oneLine(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat
}

/** Whether a value names a kind. */
export function isGoalKind(value: unknown): value is GoalKind {
  return typeof value === 'string' && (GOAL_KINDS as readonly string[]).includes(value)
}

/** File-system-safe stem for a session id. */
export function noteFileStem(sessionId: string): string {
  const stem = sessionId.replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^\.+/, '_')
  return stem === '' ? '_' : stem
}

/** Accept only a well-formed document; anything else starts empty. */
function normalise(raw: unknown): ChatNote {
  if (raw === null || typeof raw !== 'object') return EMPTY
  const candidate = raw as { items?: unknown; said?: unknown; from?: unknown }
  const items = Array.isArray(candidate.items)
    ? candidate.items.filter((item): item is GoalItem =>
      item !== null && typeof item === 'object'
      && typeof (item as GoalItem).id === 'string' && typeof (item as GoalItem).text === 'string'
      && isGoalKind((item as GoalItem).kind))
    : []
  const said = Array.isArray(candidate.said)
    ? candidate.said.filter((entry): entry is SaidEntry =>
      entry !== null && typeof entry === 'object' && typeof (entry as SaidEntry).text === 'string')
    : []
  return { version: 1, items, said, ...typeof candidate.from === 'string' ? { from: candidate.from } : {} }
}

/**
 * Whether a user-role message is something the user typed, not a message the router or
 * the harness put there (【进度提醒】, 【未完成任务】, 【系统通知】, a `<system-reminder>` …).
 */
export function isTypedByUser(text: string): boolean {
  const head = text.trimStart()
  if (head === '') return false
  return !head.startsWith('【') && !head.startsWith('<') && !head.startsWith('[Request interrupted')
}

/** Per-chat notes. One instance per plugin activation. */
export class GoalNotes {
  private readonly cache = new Map<string, ChatNote>()
  /** Listeners told after a note changed (the panel refreshes). */
  private readonly listeners = new Set<(sessionId: string) => void>()

  constructor(private readonly dir: string, private readonly now: () => Date = () => new Date()) {}

  /** Where one chat's note lives. */
  pathOf(sessionId: string): string {
    return join(this.dir, `${noteFileStem(sessionId)}.json`)
  }

  /** The note of one chat (empty when it has none). Synchronous: read once, then cached. */
  get(sessionId: string): ChatNote {
    const cached = this.cache.get(sessionId)
    if (cached !== undefined) return cached
    let note = EMPTY
    try {
      note = normalise(JSON.parse(readFileSync(this.pathOf(sessionId), 'utf8')))
    } catch {
      // No note yet (or an unreadable one): start empty.
    }
    this.cache.set(sessionId, note)
    return note
  }

  /** Be told when any note changes. */
  onChange(listener: (sessionId: string) => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private save(sessionId: string, note: ChatNote): ChatNote {
    this.cache.set(sessionId, note)
    mkdirSync(this.dir, { recursive: true })
    const path = this.pathOf(sessionId)
    const temp = `${path}.${randomUUID().slice(0, 8)}.tmp`
    writeFileSync(temp, JSON.stringify(note, undefined, 2), 'utf8')
    renameSync(temp, path)
    for (const listener of this.listeners) {
      try { listener(sessionId) } catch { /* a listener's failure is its own */ }
    }
    return note
  }

  /**
   * Add one entry. A goal or question the note already holds (same kind, same text) is
   * not added twice; it is returned as is.
   */
  add(sessionId: string, kind: GoalKind, text: string, by: GoalAuthor = 'chat'): GoalItem {
    const clean = clip(text, GOAL_TEXT_LIMIT)
    if (clean === '') throw new Error('text is empty')
    const note = this.get(sessionId)
    const same = note.items.find(item => item.kind === kind && !item.done && oneLine(item.text, 1000) === oneLine(clean, 1000))
    if (same !== undefined) return same
    const item: GoalItem = { id: `g-${randomUUID().slice(0, 6)}`, kind, text: clean, at: this.now().toISOString(), by }
    let items = [...note.items, item]
    if (items.length > GOAL_ITEM_LIMIT) {
      // Full: drop the oldest finished entries first, then the oldest ideas.
      const drop = (pick: (entry: GoalItem) => boolean): void => {
        while (items.length > GOAL_ITEM_LIMIT) {
          const index = items.findIndex(pick)
          if (index < 0) return
          items.splice(index, 1)
        }
      }
      items = [...items]
      drop(entry => entry.done === true)
      drop(entry => entry.kind === 'idea' && entry.id !== item.id)
      if (items.length > GOAL_ITEM_LIMIT) throw new Error(`the note is full (${String(GOAL_ITEM_LIMIT)} entries): remove or merge some first`)
    }
    this.save(sessionId, { ...note, items })
    return item
  }

  /** Change one entry's text or kind, or mark it done / open again. */
  update(sessionId: string, id: string, change: { readonly text?: string; readonly kind?: GoalKind; readonly done?: boolean }): GoalItem {
    const note = this.get(sessionId)
    const index = note.items.findIndex(item => item.id === id)
    if (index < 0) throw new Error(`no entry ${id} in this chat's note`)
    const old = note.items[index]!
    const text = change.text === undefined ? old.text : clip(change.text, GOAL_TEXT_LIMIT)
    if (text === '') throw new Error('text is empty')
    const done = change.done ?? old.done
    const next: GoalItem = {
      id: old.id,
      kind: change.kind ?? old.kind,
      text,
      at: old.at,
      by: old.by,
      ...done === true ? { done: true, doneAt: old.done === true ? old.doneAt ?? this.now().toISOString() : this.now().toISOString() } : {},
    }
    const items = [...note.items]
    items[index] = next
    this.save(sessionId, { ...note, items })
    return next
  }

  /** Remove one entry. */
  remove(sessionId: string, id: string): boolean {
    const note = this.get(sessionId)
    const items = note.items.filter(item => item.id !== id)
    if (items.length === note.items.length) return false
    this.save(sessionId, { ...note, items })
    return true
  }

  /** Record one message the user typed (the newest {@link SAID_LIMIT} are kept). */
  said(sessionId: string, text: string): void {
    const clean = clip(text, SAID_TEXT_LIMIT)
    if (clean === '') return
    const note = this.get(sessionId)
    const last = note.said[note.said.length - 1]
    if (last !== undefined && last.text === clean) return
    const said = [...note.said, { at: this.now().toISOString(), text: clean }].slice(-SAID_LIMIT)
    this.save(sessionId, { ...note, said })
  }

  /**
   * 「更新」: start `to`'s note from `from`'s: every open entry, the finished goals still
   * shown, and the user's latest words. `to`'s own entries (if any) are kept.
   * @returns how many entries were carried over.
   */
  carry(from: string, to: string): number {
    if (from === to) return 0
    const source = this.get(from)
    const target = this.get(to)
    const have = new Set(target.items.map(item => `${item.kind}\n${item.text}`))
    const doneGoals = source.items.filter(item => item.done === true).slice(-DONE_SHOWN)
    const moved = source.items
      .filter(item => item.done !== true || doneGoals.includes(item))
      .filter(item => !have.has(`${item.kind}\n${item.text}`))
    if (moved.length === 0 && source.said.length === 0) return 0
    const items = [...target.items, ...moved].slice(-GOAL_ITEM_LIMIT)
    const said = [...source.said, ...target.said].slice(-SAID_LIMIT)
    this.save(to, { version: 1, items, said, from })
    return moved.length
  }
}

/** First line of the note in the model's context. */
export const NOTE_HEAD = '【目标笔记】'

/**
 * The note as the model reads it on every request (runtime context).
 *
 * It names the ids, so the chat can update an entry; finished goals are listed last and
 * briefly. An empty note still says what the note is for, because the chat has to start it.
 */
export function noteContextText(note: ChatNote): string {
  const open = note.items.filter(item => item.done !== true)
  const done = note.items.filter(item => item.done === true).slice(-DONE_SHOWN)
  if (open.length === 0 && done.length === 0) {
    return [
      `${NOTE_HEAD}这个对话还没有记录。`,
      '用户一说出目标、要求、不要做的事、想法或决定，就马上用 `goal_note`（action `add`）用用户自己的话记下；',
      '这份笔记每次请求都会带上，压缩对话也不会丢。',
    ].join('\n')
  }
  const body = [
    `${NOTE_HEAD}这个对话里用户定下的事。每次请求都会带上，压缩对话也不会丢。`,
    '它比对话总结和你的记忆更可靠：两者对不上时以这里为准；这里没写、你又拿不准的，问用户，不要猜。',
  ]
  for (const kind of GOAL_KINDS) {
    const rows = open.filter(item => item.kind === kind)
    if (rows.length === 0) continue
    body.push('', `${KIND_LABEL[kind]}：`, ...rows.map(item => `- [${item.id}] ${oneLine(item.text, GOAL_TEXT_LIMIT)}`))
  }
  if (done.length > 0) {
    body.push('', '已经完成的：', ...done.map(item => `- [${item.id}] ${oneLine(item.text, 160)}`))
  }
  body.push('', '用户说出新的目标、要求、想法或决定，或者改了主意，就用 `goal_note` 增改；目标达成用 `done` 标记。')
  return body.join('\n')
}

/**
 * The user's own latest words, for a chat that just lost them (compacted or renewed).
 * @param note - the chat's note.
 * @param max - how many messages, newest last.
 * @returns the text, or undefined when there is nothing to show.
 */
export function saidText(note: ChatNote, max = 8): string | undefined {
  const said = note.said.slice(-max)
  if (said.length === 0) return undefined
  return [
    '用户最近亲口说的话（原文，最新的在最后）：',
    ...said.map(entry => `- ${oneLine(entry.text, SAID_TEXT_LIMIT)}`),
  ].join('\n')
}

/**
 * The goals and requirements a worker should keep in mind, for the text it is handed.
 * Ideas are left out (they are for the chat to weigh), and so are questions.
 * @returns the block, or undefined when the note has none.
 */
export function workerGoalsText(note: ChatNote, limit = 1500): string | undefined {
  const rows = note.items
    .filter(item => item.done !== true && (item.kind === 'goal' || item.kind === 'constraint' || item.kind === 'decision'))
    .map(item => `- ${KIND_LABEL[item.kind].replace(/（.*）$/, '')}：${oneLine(item.text, 300)}`)
  if (rows.length === 0) return undefined
  const kept: string[] = []
  let size = 0
  for (const row of rows) {
    if (size + row.length > limit) break
    kept.push(row)
    size += row.length + 1
  }
  return [
    '用户在聊天里定下的目标和要求（帮你把握方向；只做你这个任务的范围，和任务说明冲突时以任务说明为准，拿不准就停下来问）：',
    ...kept,
    ...kept.length < rows.length ? [`- （另有 ${String(rows.length - kept.length)} 条未列出）`] : [],
  ].join('\n')
}
