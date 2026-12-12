/**
 * This DSH on the cloud channel (dsh-hub as the one place every task lives).
 *
 *  1. Mirror: every task the local router (dsh-router-b, `ctx.hostRouter`)
 *     runs is registered on the hub as a task this DSH runs itself
 *     (`run_here`, origin `local`, executor `dsh-self/<profile>/<partition>`),
 *     and kept up to date: stage, a progress line, the worker's session log
 *     (prompts, answers, tool calls) and the final result. So a task started
 *     here is visible to every other DSH and to the cloud 聊天对话: no task is
 *     isolated on one machine.
 *  2. Stream: this DSH's mail on the hub's event stream (`/v1/ctl/events?inbox=mine`,
 *     long poll: the tasks it published, from this profile) is turned into
 *     【进度提醒】 lines in its 聊天对话 (through `hostRouter.notice`). Another DSH's tasks
 *     never show here (`watchAll: true` for an observer that wants the whole hub).
 *     The end of a run (completed / failed / a question) goes out whole, once per
 *     task and attempt; a task nobody took comes back here to decide (fallback_due).
 *
 * Offline: the mirror compares the router's board with what the hub last
 * accepted (kept in <DSH home>/agent-hub/sync-<profile>.json). Whatever could
 * not be sent stays "not yet sent" and goes out on the next pass once the hub
 * is reachable again: the latest stage, every session entry not yet uploaded,
 * and the result. Nothing is lost across a DSH restart either.
 *
 * @module host-agent-hub/sync
 */

import { unlinkSync } from 'node:fs'
import { access, appendFile, copyFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { cleanErrorLine } from './error-format.js'

/** Router states that are over, and how each one ends on the hub. */
const FINISHED = { done: 'completed', verified: 'completed', reported: 'completed', failed: 'failed', cancelled: 'cancelled' }
const ROLES = new Set(['user', 'assistant', 'tool', 'system', 'note'])
const TASK_ID_RE = /^[A-Za-z0-9_.-]{1,96}$/
const PROFILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const SESSION_BATCH = 200
const TEXT_MAX = 20000
/** How long a mirrored row may be missing from the board before its hub task is closed. */
const ORPHAN_MS = 10 * 60_000
/** How many tasks' last 聊天对话 line are remembered (so a repeat is never announced twice). */
const SAID_MAX = 300
/** Internal exchange control/trail files excluded when scanning downloaded input attachments. */
const EXCHANGE_INTERNAL_FILES = new Set([
  'task.json',
  'claim.json',
  'ABORTED.json',
  'RELEASED.json',
  'progress.jsonl',
  'session.jsonl',
  '.executor-start.json',
])

function isExchangeInputFile(name) {
  if (typeof name !== 'string' || name === '') return false
  if (EXCHANGE_INTERNAL_FILES.has(name)) return false
  if (name.startsWith('.') || name.endsWith('.') || name.endsWith('.tmp')) return false
  return true
}

/**
 * Append target workspace_path, git ref, and downloaded input attachment paths to a remote task's
 * instruction so the local DSH worker can directly read/use delivered scripts and attachments.
 */
export function enrichRemoteInstruction(task, workDir, inputFiles = []) {
  const base = String(task?.instruction ?? '')
  const lines = []
  const workspacePath = typeof task?.workspace_path === 'string' && task.workspace_path.trim() !== ''
    ? task.workspace_path.trim()
    : undefined
  const ref = typeof task?.ref === 'string' && task.ref.trim() !== ''
    ? task.ref.trim()
    : undefined
  const files = (Array.isArray(inputFiles) ? inputFiles : [])
    .filter(isExchangeInputFile)
    .sort()

  if (workspacePath !== undefined) lines.push(`目标工作区路径：${workspacePath}`)
  if (ref !== undefined) lines.push(`目标 Git Ref：${ref}`)
  if (files.length > 0) {
    lines.push('输入附件（已下载至本地任务目录）：')
    for (const name of files) {
      const fullPath = typeof workDir === 'string' && workDir.trim() !== '' ? join(workDir, name) : name
      lines.push(`- ${name}: ${fullPath}`)
    }
  }
  if (lines.length === 0) return base
  const block = `[远端投递上下文]\n${lines.join('\n')}`
  return base.trim() === '' ? block : `${base}\n\n${block}`
}

/** Hub task id of one local router row: deterministic, so a restart never registers it twice. */
export function hubTaskId(profile, rowId) {
  const clean = `local_${profile}_${rowId}`.replace(/[^A-Za-z0-9_.-]/g, '-')
  return clean.length <= 96 ? clean : `${clean.slice(0, 80)}_${hash(clean)}`
}

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0
  return h.toString(36)
}

/** The stage a router row is at, as the hub names stages. */
export function stageOf(row) {
  switch (row.state) {
    case 'queued': return 'received'
    case 'dispatched': return 'started'
    case 'running': case 'interrupted': return 'step'
    case 'blocked': case 'suspended': return 'blocked'
    default: return undefined
  }
}

/** One line on what a row is doing now (todo step, why it waits). */
export function lineOf(row) {
  if (row.state === 'blocked') return `等你处理：${row.resumeNote ?? '已暂停'}`
  if (row.state === 'suspended') return `已挂起：${row.suspendReason || (row.waitingOn ?? []).join('、') || '等待前置任务'}`
  if (row.state === 'queued') return (row.waitingFor?.length ?? 0) > 0 ? `排队，等 ${row.waitingFor.join('、')}` : '排队中'
  if (row.state === 'interrupted') return '重启后接着做'
  if (row.todos && Number.isFinite(row.todos.total) && row.todos.total > 0) {
    const done = Number.isFinite(row.todos.done) ? row.todos.done : 0
    return `[${done}/${row.todos.total}] ${row.todos.current ?? ''}`.trim()
  }
  const todo = row.todos?.current ? `${row.todos.ratio ?? ''} ${row.todos.current}`.trim() : undefined
  return todo ?? (row.state === 'dispatched' ? '已开始' : '进行中')
}

/** Numeric progress (0..1) from row todos when present, else row.progress. */
function progressOf(row) {
  if (row.todos && Number.isFinite(row.todos.total) && row.todos.total > 0) {
    const done = Number.isFinite(row.todos.done) ? row.todos.done : 0
    return Math.min(1, Math.max(0, done / row.todos.total))
  }
  return typeof row.progress === 'number' ? Math.min(1, Math.max(0, row.progress)) : undefined
}

function textBlocks(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.flatMap((block) => {
    if (typeof block === 'string') return [block]
    if (block && typeof block === 'object' && typeof block.text === 'string') return [block.text]
    return []
  }).join('\n')
}

function preview(value) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  try { return JSON.stringify(value) } catch { return String(value) }
}

/** A DSH session log (sessionQuery.readSession events) -> hub session entries. */
export function sessionEntriesOf(events) {
  const out = []
  for (const event of events ?? []) {
    const data = event?.data ?? {}
    const at = typeof event?.time === 'number' ? new Date(event.time).toISOString() : undefined
    let entry
    if (event?.type === 'tool/call') {
      entry = { role: 'tool', name: typeof data.name === 'string' ? data.name : 'tool', text: `调用 ${preview(data.arguments ?? data.input)}` }
    } else if (event?.type === 'tool/result') {
      // Compaction re-surfaces older results (surfaceOp other than append): history, not new output.
      if (event.surfaceOp !== undefined && event.surfaceOp !== 'append') continue
      // DSH 0.2.2 keeps the result under data.message ({ toolCallId, toolName, content, isError }).
      const message = data.message && typeof data.message === 'object' ? data.message : data
      const body = textBlocks(message.content ?? message.output) || preview(message.output ?? message.result ?? data.error)
      const name = typeof message.toolName === 'string' ? message.toolName : typeof data.name === 'string' ? data.name : 'result'
      entry = { role: 'tool', name, text: body }
      if (message.isError === true || data.error !== undefined) entry.error = true
    } else if (event?.type === 'turn/end') {
      const kind = data?.reason?.kind
      entry = { role: 'note', text: `回合结束：${typeof kind === 'string' ? kind : 'unknown'}` }
    } else if (event?.type === 'assistant/attempt') {
      continue
    } else {
      const message = data.message ?? data
      const role = typeof message?.role === 'string' ? message.role
        : String(event?.type).startsWith('assistant/') ? 'assistant' : String(event?.type).startsWith('user/') ? 'user' : undefined
      if (!ROLES.has(role)) continue
      const text = textBlocks(message.content)
      if (text.trim() === '') continue
      entry = { role, text }
    }
    if (entry.text.length > TEXT_MAX) entry.text = `${entry.text.slice(0, TEXT_MAX)}\n[...]`
    if (at !== undefined) entry.at = at
    out.push(entry)
  }
  return out
}

/** Network trouble (retry later) as opposed to the hub refusing the call. */
export function isOffline(error) {
  if (error?.fromHub === true) return error.status >= 500
  return error?.status === undefined || error.status >= 500 || ['hub-unreachable', 'hub-timeout'].includes(error.code)
}

/**
 * The hub (or a proxy in front of it) is busy rather than saying no: a rate limit, a request
 * that timed out. Like being offline, it is waited out, never taken as "this task is not ours".
 */
export function isBusy(error) {
  return [408, 425, 429].includes(error?.status)
}

/** First non-empty line of a text, at most `max` characters. */
function oneLine(text, max) {
  const line = String(text ?? '').split(/\r?\n/).map(part => part.trim()).find(part => part !== '') ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/**
 * Whether a hub stream event is about a task this DSH mirrored itself. The
 * hub's feed carries `origin` as a kind string ('local' / 'controller') plus
 * `created_by` and `dsh_profile`; older builds sent an object.
 */
export function isOwnMirror(event, controllerId, profile) {
  const kind = typeof event.origin === 'string' ? event.origin : event.origin?.kind
  if (kind !== 'local') return false
  const by = event.created_by ?? event.origin?.by
  if (by !== controllerId) return false
  return event.dsh_profile === undefined || event.dsh_profile === profile
}

/** Hub stream event -> one 聊天对话 line, or undefined when it is not worth a line. */
export function noticeOf(event) {
  const who = event.agent && event.agent !== 'dsh-self' ? `（${event.agent}）` : ''
  const title = `「${oneLine(event.title ?? event.task_id, 60)}」${who}`
  const said = oneLine(String(event.message ?? '').split(/^--- report ---$/m)[0], 120)
  const msg = said ? `：${said}` : ''
  const where = event.dsh_profile ? `${event.created_by ?? 'DSH'}（${event.dsh_profile}）` : event.created_by ?? event.origin?.by ?? '另一台 DSH'
  switch (event.kind) {
    case 'created': return `云端新任务 ${title}`
    case 'registered': return `${where} 在本地开始 ${title}`
    case 'leased': return `${title} 已被领取`
    case 'progress': {
      if (event.stage === 'blocked') return `${title} 卡住了${msg}`
      if (event.stage === 'needs_input') return `${title} 需要回答${msg}（回答：task_answer ${event.task_id}）`
      if (event.stage === 'started') return `${title} 开始做了${msg}`
      // An older client re-sends "working" to keep its lease: that is not news.
      if (!event.message || /^working$/i.test(String(event.message).trim())) return undefined
      return `${title} 进度${msg}`
    }
    case 'completed': return `${title} 完成${msg}`
    // A worker that handed the task back with a question (needs_input / partial) ends as
    // failed on the hub; to the 聊天对话 that is a question, not a failure.
    case 'failed': {
      if (event.stage === 'needs_input') return `${title} 需要回答${msg}`
      const cleanWhy = cleanErrorLine(event.message)
      return `${title} 失败${cleanWhy ? `：${oneLine(cleanWhy, 140)}` : msg}`
    }
    case 'cancelled': return `${title} 已取消`
    case 'needs_input': return `${title} 需要回答${msg}`
    // Handed back with a question: it waits on the user; the answer goes back to the same worker.
    case 'waiting_input': return `${title} 需要回答${msg}（回答：task_answer ${event.task_id}）`
    case 'answered': return `${title} 已把回答交回 worker`
    // Past its due time (hub.json due / due_minutes): the user decides, unless the hub already reassigned it.
    case 'overdue': {
      const m = /(\d+) min since it was published, due after (\d+) min/.exec(String(event.message ?? ''))
      const late = m ? `（已 ${m[1]} 分钟，期限 ${m[2]} 分钟）` : msg
      return /taken from/.test(String(event.message))
        ? `${title} 超时${late}，已从原来的 worker 收回改派给别人`
        : `${title} 超时${late}，需要你决定：继续等、改派（task_retry 或 task_dispatch 带 replaces）还是取消（task_cancel）`
    }
    // The hub took it back from its worker because it ran past its due time (on_overdue: reassign).
    case 'requeued': return /^overdue/.test(String(event.message ?? ''))
      ? `${title} 超时，已从原来的 worker 收回，重新排队给别的 worker`
      : `${title} 退回队列${msg}`
    // Nobody took it: it is back with the DSH that published it (this one).
    case 'fallback_due': return `${title} 没人接（${/no worker/.test(String(event.message)) ? '能接的 worker 都不在线' : '能接的 worker 都忙'}），需要你决定：自己做（fallback_take）、改派（task_dispatch 带 replaces）还是取消`
    default: return undefined
  }
}

/** A line that waits on the user (a question, or a decision): later news in the same read must not hide it. */
const ASKS = /需要你决定|需要回答/
/** Events that settle such a line: once one of them follows, the question or decision is gone. */
const SETTLES = new Set(['answered', 'completed', 'failed', 'cancelled', 'waiting_input', 'needs_input'])

/** Kinds that end a run: the publisher gets the whole result once per (task, attempt). */
const FINAL_KINDS = new Set(['completed', 'failed', 'needs_input', 'waiting_input'])
/** High-signal event kinds a leader watches from other DSH devices (no noisy progress spam). */
const LEADER_REMOTE_KINDS = new Set(['completed', 'failed', 'waiting_input', 'needs_input', 'overdue', 'fallback_due', 'cancelled'])
/** Task states whose end line a gap in the event stream may have swallowed (see catchUp). */
const CATCH_UP_STATUSES = ['completed', 'failed', 'waiting_input']
/** At most this many end lines one by one after a gap; the rest are counted in one line. */
const CATCH_UP_LINES = 20

/** Text flattened to one line (a 聊天对话 notice is one line per item), at most `max` characters. */
function flat(text, max) {
  const line = String(text ?? '').replace(/\s*\r?\n\s*/g, ' / ').replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/**
 * The full result of one run, as the one line the publisher's 聊天对话 gets: what came out
 * (summary, or the question, or why it failed), the files, which attempt it was and
 * where to read the rest. `task` is the hub's task (`getTask`).
 */
export function resultLineOf(task, event = {}) {
  const who = task.agent && task.agent !== 'dsh-self' ? `（${task.result?.agent ?? task.assigned_to ?? task.agent}）` : ''
  const title = `「${oneLine(task.title ?? task.task_id, 60)}」${who}`
  const r = { ...(task.result ?? {}) }
  // The worker's closing block (--- report --- summary / touched / left) is part of the result: keep it, drop the marker.
  if (typeof r.summary === 'string') r.summary = r.summary.replace(/^--- report ---$/m, '')
  const attempt = event.attempt ?? task.attempts
  const tail = `（${attempt > 1 ? `第 ${attempt} 次；` : ''}全文：task_get ${task.task_id}）`
  const files = (r.outputs ?? []).map(o => o?.name).filter(Boolean)
  const out = files.length > 0 ? `；产出 ${files.slice(0, 5).join('、')}${files.length > 5 ? ` 等 ${files.length} 个` : ''}` : ''
  if (r.needs_input !== undefined && r.needs_input !== null) {
    // A hub with the answer loop keeps the task open (waiting_input): answer it, do not re-dispatch.
    const how = task.status === 'waiting_input' ? `（回答：task_answer ${task.task_id}；全文：task_get ${task.task_id}）` : tail
    return `${title} 需要回答：${flat(r.needs_input, 600)}${how}`
  }
  // A summary that ends a sentence (。) and then "；产出" reads twice-stopped; drop the full stop.
  const said = text => (out === '' ? text : text.replace(/[。．.]$/, ''))
  if (task.status === 'completed') return `${title} 完成：${said(flat(r.summary, 800)) || '（没写总结）'}${out}${tail}`
  const why = cleanErrorLine(r.error, r.summary || event.message || '')
  return `${title} 失败：${said(flat(why, 600)) || '（没写原因）'}${out}${tail}`
}

/**
 * Whether a hub event / task is this DSH's mail: it published the task (its controller,
 * and its profile when the task says one), or it runs the task for its publisher and the
 * task was cancelled. A hub that already filters by inbox sends nothing else; an older
 * hub sends everything, so this check stays.
 */
export function isMine(item, controllerId, profile) {
  if (item.created_by === controllerId && (item.reply_to === undefined || item.reply_to === null || item.reply_to === profile)) return true
  return item.held_by === controllerId && item.kind === 'cancelled'
}

/**
 * @param {object} deps
 * @param {object} deps.client               hub client (hub-client.js)
 * @param {() => object | undefined} deps.router   hostRouter service ({ snapshot, notice? })
 * @param {() => object | undefined} deps.sessions sessionQuery service ({ readSession })
 * @param {string} deps.profile              this DSH's profile name
 * @param {string} deps.stateFile            where the sync state is kept
 * @param {object} deps.logger
 * @param {object} [deps.options]            { mirror, notices, watchAll, intervalMs, stepEveryMs, backfillHours, waitSeconds, stallMinutes, stallCheckMs }
 */
export function createSync(deps) {
  const { client, logger } = deps
  const opts = {
    mirror: true,
    notices: true,
    watchAll: false,
    intervalMs: 10_000,
    exchangeIntervalMs: 2_500,
    stepEveryMs: 30_000,
    backfillHours: 12,
    waitSeconds: 20,
    stallMinutes: 20,
    stallCheckMs: 120_000,
    reapOfflineHours: 24,
    reapCheckMs: 300_000,
    orphanMs: ORPHAN_MS,
    exchangeDir: undefined,
    claimAllExchange: false,
    claimFromHub: false,
    role: undefined,
    leader: undefined,
    ...deps.options,
  }
  const now = deps.now ?? (() => Date.now())
  const profile = PROFILE_RE.test(deps.profile ?? '') ? deps.profile : 'default'
  let state = {
    tasks: {},
    remote: {},
    hubOrphans: {},
    reapRefused: {},
    cursor: undefined,
    startedAt: undefined,
    readAt: undefined,
    said: {},
    stalled: {},
    delivered: {},
  }
  let loaded = false
  let stopped = false
  let mirrorBusy = false
  let claimBusy = false
  let hubClaimSupported = true
  let exchangeTimer
  let bridgeLockPath
  let tmpSeq = 0
  const pendingSleeps = new Set()
  const lastStep = new Map() // hub task id -> ms of the last step notice / step event sent
  let offlineSince

  const controllerId = () => client.config?.controllerId
  const resolveExchangeDir = () => opts.exchangeDir ?? client.config?.exchangeDir

  function currentRole() {
    if (typeof deps.getRole === 'function') {
      const r = deps.getRole()
      if (r && (r.role === 'leader' || r.role === 'follower')) return r
    }
    if (opts.role === 'leader' || opts.role === 'follower') {
      return { role: opts.role, leaderId: opts.leader ?? client.config?.leader ?? 'dsh-cloud', takenOver: false }
    }
    return { role: 'follower', leaderId: opts.leader ?? client.config?.leader ?? 'dsh-cloud', takenOver: false }
  }
  const isLeader = () => currentRole().role === 'leader'

  function notifyRoleChange() {
    const info = currentRole()
    const router = deps.router?.()
    try {
      router?.setCoordinationRole?.({
        role: info.role,
        leaderId: info.leaderId,
        controllerId: controllerId(),
        profile,
        takenOver: info.takenOver === true,
      })
    } catch { /* ignore */ }
    return info
  }

  async function load() {
    if (loaded) return
    loaded = true
    try {
      const raw = JSON.parse(await readFile(deps.stateFile, 'utf8'))
      if (raw && typeof raw === 'object') {
        state = {
          tasks: raw.tasks ?? {},
          remote: raw.remote ?? {},
          hubOrphans: raw.hubOrphans ?? {},
          reapRefused: raw.reapRefused ?? {},
          cursor: raw.cursor,
          startedAt: raw.startedAt,
          readAt: raw.readAt,
          said: raw.said ?? {},
          stalled: raw.stalled ?? {},
          delivered: raw.delivered ?? {},
        }
      }
    } catch { /* first run */ }
    state.startedAt ??= new Date(now()).toISOString()
  }

  async function save() {
    await mkdir(dirname(deps.stateFile), { recursive: true })
    const tmp = `${deps.stateFile}.${++tmpSeq}.tmp`
    await writeFile(tmp, JSON.stringify(state), 'utf8')
    await rename(tmp, deps.stateFile)
  }

  async function writeAtomicJson(filePath, data) {
    await mkdir(dirname(filePath), { recursive: true })
    const tmp = `${filePath}.${++tmpSeq}.tmp`
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    await rename(tmp, filePath)
  }

  async function writeBridgeLock(exDir) {
    if (stopped) return
    const lockPath = join(exDir, '.dsh-bridge.lock')
    bridgeLockPath = lockPath
    await writeAtomicJson(lockPath, {
      pid: globalThis.process?.pid ?? 0,
      profile,
      updated_at: new Date(now()).toISOString(),
      by: 'dsh-router',
    })
    if (stopped) removeBridgeLock()
  }

  function removeBridgeLock() {
    const candidates = new Set()
    if (typeof bridgeLockPath === 'string' && bridgeLockPath !== '') candidates.add(bridgeLockPath)
    const exDir = resolveExchangeDir()
    if (typeof exDir === 'string' && exDir.trim() !== '') candidates.add(join(exDir, '.dsh-bridge.lock'))
    bridgeLockPath = undefined
    for (const lockPath of candidates) {
      try {
        unlinkSync(lockPath)
      } catch (error) {
        if (error?.code !== 'ENOENT') {
          logger.debug?.(`agent-hub sync: unlink ${lockPath}: ${error?.message ?? error}`)
        }
      }
    }
  }

  async function listExchangeInputFiles(workDir) {
    try {
      const entries = await readdir(workDir, { withFileTypes: true })
      return entries
        .filter(ent => !ent.isDirectory() && isExchangeInputFile(ent.name))
        .map(ent => ent.name)
        .sort()
    } catch {
      return []
    }
  }

  async function fileExists(filePath) {
    try { await access(filePath); return true } catch { return false }
  }

  function wentOffline(error) {
    if (offlineSince === undefined) {
      offlineSince = now()
      logger.warn(`agent-hub sync: hub not reachable (${error?.code ?? error?.message ?? error}); keeping local changes until it is back`)
    }
  }

  function backOnline() {
    if (offlineSince !== undefined) {
      logger.info(`agent-hub sync: hub reachable again after ${Math.round((now() - offlineSince) / 1000)} s; sending what waited`)
      offlineSince = undefined
    }
  }

  /** Rows worth mirroring: anything not finished, and finished rows changed within backfillHours. */
  function wanted(row, known) {
    if (known !== undefined || typeof row.hubTaskId === 'string') return true
    if (FINISHED[row.state] === undefined) return true
    return now() - Date.parse(row.updatedAt ?? row.createdAt ?? 0) < opts.backfillHours * 3600_000
  }

  async function readSessionEntries(row) {
    const reader = deps.sessions?.()
    if (row.sessionId === undefined || reader === undefined || typeof reader.readSession !== 'function') return undefined
    let events
    try { events = (await reader.readSession(row.sessionId)).events } catch (error) {
      logger.debug?.(`agent-hub sync: session ${row.sessionId} not readable: ${error?.message ?? error}`)
      return undefined
    }
    return sessionEntriesOf(events)
  }

  async function uploadSession(row, rec, hubId = rec.hubId) {
    const entries = await readSessionEntries(row)
    if (entries === undefined) return
    const sent = rec.session ?? 0
    for (let i = sent; i < entries.length; i += SESSION_BATCH) {
      await client.appendSession(hubId, entries.slice(i, i + SESSION_BATCH))
      rec.session = Math.min(entries.length, i + SESSION_BATCH)
    }
  }

  async function writeExchangeSession(row, rec, workDir) {
    const entries = await readSessionEntries(row)
    if (entries === undefined) return
    const sent = rec.session ?? 0
    if (sent >= entries.length) return
    const lines = entries.slice(sent).map(e => JSON.stringify({ ...e, at: e.at ?? new Date(now()).toISOString() })).join('\n') + '\n'
    await mkdir(workDir, { recursive: true })
    await appendFile(join(workDir, 'session.jsonl'), lines, 'utf8')
    rec.session = entries.length
  }

  /**
   * Claim cross-device DSH tasks from the local worker exchange directory (`inbox/<id>/task.json`),
   * move them into `working/<id>/` with `claim.json`, and dispatch into `router.dispatchRemote`.
   * Also propagates `working/<id>/ABORTED.json` to `router.cancelTask`.
   */
  async function claimExchangeOnce() {
    if (claimBusy) return { claimed: 0, aborted: 0, failed: 0, skipped: true }
    claimBusy = true
    try {
      await load()
      const exDir = resolveExchangeDir()
      if (typeof exDir !== 'string' || exDir.trim() === '') return { claimed: 0, aborted: 0, failed: 0 }
      const router = deps.router?.()
      let claimed = 0
      let aborted = 0
      let failed = 0

      // 0) Refresh live bridge lock when dispatchRemote is available so agent_client.py /
      //    worker_executor.py know DSH is actively bridging this exchange directory.
      if (router !== undefined && typeof router.dispatchRemote === 'function') {
        try {
          await writeBridgeLock(exDir)
        } catch (error) {
          logger.warn(`agent-hub sync: write .dsh-bridge.lock: ${error?.message ?? error}`)
        }
      }

      // 1) Check ABORTED.json for active exchange-bridged tasks
      for (const [rowId, rec] of Object.entries(state.remote)) {
        if (rec?.via !== 'exchange' || rec.finished) continue
        const workDir = rec.workDir ?? join(exDir, 'working', rec.hubTaskId)
        if (await fileExists(join(workDir, 'ABORTED.json'))) {
          try { await router?.cancelTask?.(rowId, '云端已取消') } catch (error) {
            logger.warn(`agent-hub sync: cancelTask ${rowId}: ${error?.message ?? error}`)
          }
          rec.finished = true
          aborted++
        }
      }

      // 2) Scan inbox/ for tasks targeted at DSH
      if (router !== undefined && typeof router.dispatchRemote === 'function') {
        const inboxDir = join(exDir, 'inbox')
        let names = []
        try { names = (await readdir(inboxDir)).sort() } catch { names = [] }
        for (const taskId of names) {
          if (taskId.startsWith('.') || !TASK_ID_RE.test(taskId)) continue
          const src = join(inboxDir, taskId)
          const taskPath = join(src, 'task.json')
          let task
          try { task = JSON.parse(await readFile(taskPath, 'utf8')) } catch { continue }
          if (!task || typeof task !== 'object') continue
          const agent = typeof task.agent === 'string' ? task.agent : ''
          const eligible = task.context?.delegate_to_dsh === true
            || agent.startsWith('dsh-')
            || agent.startsWith('dsh:')
            || opts.claimAllExchange === true
          if (!eligible) continue
          const workingDir = join(exDir, 'working')
          const dst = join(workingDir, taskId)
          if (await fileExists(dst)) continue
          try {
            await mkdir(workingDir, { recursive: true })
            await rename(src, dst)
          } catch { continue }
          await writeAtomicJson(join(dst, 'claim.json'), {
            pid: globalThis.process?.pid ?? 0,
            claimed_at: new Date(now()).toISOString(),
            by: 'dsh-router',
          })
          const inputFiles = await listExchangeInputFiles(dst)
          let dispatched
          try {
            dispatched = await router.dispatchRemote({
              hubTaskId: taskId,
              title: task.title,
              instruction: enrichRemoteInstruction(task, dst, inputFiles),
              workspace: task.workspace,
              partition: task.context?.partition ?? task.workspace,
              priority: numericPriority(task.priority),
            })
          } catch (error) {
            const rawMessage = String(error?.message ?? error ?? '本地派发失败')
            const cleanSummary = cleanErrorLine(error, rawMessage) || rawMessage
            logger.warn(`agent-hub sync: dispatchRemote ${taskId} failed: ${rawMessage}`)
            try {
              await writeAtomicJson(join(exDir, 'failed', taskId, 'result.json'), {
                task_id: taskId,
                status: 'failed',
                summary: cleanSummary.slice(0, 4000),
                error: {
                  code: 'DISPATCH_FAILED',
                  message: rawMessage.slice(0, 1800),
                  summary: cleanSummary,
                  retryable: false,
                },
                completed_at: new Date(now()).toISOString(),
              })
            } catch (writeError) {
              logger.warn(`agent-hub sync: write failed result for ${taskId}: ${writeError?.message ?? writeError}`)
            }
            failed++
            continue
          }
          const rowId = typeof dispatched === 'string'
            ? dispatched
            : (dispatched?.id ?? dispatched?.rowId ?? dispatched?.taskId ?? taskId)
          state.remote[rowId] = { hubTaskId: taskId, via: 'exchange', workDir: dst, session: 0 }
          claimed++
        }
      }

      if (claimed > 0 || aborted > 0) await save()
      return { claimed, aborted, failed }
    } finally {
      claimBusy = false
    }
  }

  /** Hub priority ('high' | 'normal' | 'low') -> router numeric priority. */
function numericPriority(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value === 'high') return 10
  if (value === 'low') return -10
  return 0
}

/** Optional direct hub claim for DSH (`POST /v1/ctl/claim`); auto-disables on 404. */
  async function claimHubOnce() {
    if (opts.claimFromHub !== true || !hubClaimSupported || typeof client.claimForDsh !== 'function') return { claimed: 0 }
    const router = deps.router?.()
    if (router === undefined || typeof router.dispatchRemote !== 'function') return { claimed: 0 }
    let res
    try {
      res = await client.claimForDsh({ profile, workspaces: opts.workspaces, limit: opts.claimLimit ?? 5 })
    } catch (error) {
      if (error?.status === 404 || error?.code === 'not-found') {
        hubClaimSupported = false
        return { claimed: 0 }
      }
      if (isOffline(error) || isBusy(error)) { wentOffline(error); return { claimed: 0 } }
      throw error
    }
    const items = Array.isArray(res?.tasks) ? res.tasks : (res?.task ? [res.task] : [])
    let claimed = 0
    for (const task of items) {
      if (typeof task?.task_id !== 'string') continue
      const dispatched = await router.dispatchRemote({
        hubTaskId: task.task_id,
        title: task.title,
        instruction: task.instruction,
        workspace: task.workspace,
        partition: task.context?.partition ?? task.workspace,
        priority: numericPriority(task.priority),
      })
      const rowId = typeof dispatched === 'string'
        ? dispatched
        : (dispatched?.id ?? dispatched?.rowId ?? dispatched?.taskId ?? task.task_id)
      state.remote[rowId] = { hubTaskId: task.task_id, via: 'hub', session: 0 }
      claimed++
    }
    return { claimed }
  }

  /** Sync a remote-claimed task (exchange bridge or direct hub claim) WITHOUT calling registerLocal. */
  async function syncRemoteRow(row, rec) {
    if (rec.finished) return
    const hubId = rec.hubTaskId
    const final = FINISHED[row.state]
    const stage = stageOf(row)
    const line = lineOf(row)
    const progress = progressOf(row)
    const key = `${row.state}|${line}`
    const changed = key !== rec.sent
    const stepDue = now() - (lastStep.get(hubId) ?? 0) >= opts.stepEveryMs

    if (rec.via === 'exchange') {
      const exDir = resolveExchangeDir() ?? dirname(dirname(rec.workDir))
      const workDir = rec.workDir ?? join(exDir, 'working', hubId)
      if (final === undefined && changed && (stage !== 'step' || stepDue || rec.sentStage !== 'step')) {
        await mkdir(workDir, { recursive: true })
        await appendFile(join(workDir, 'progress.jsonl'), `${JSON.stringify({ stage, message: line, progress, at: new Date(now()).toISOString() })}\n`, 'utf8')
        rec.sent = key
        rec.sentStage = stage
        if (stage === 'step') lastStep.set(hubId, now())
      }
      if (final !== undefined || stepDue || changed) await writeExchangeSession(row, rec, workDir)
      if (final === undefined) return

      const outDir = join(exDir, 'outbox', hubId)
      await mkdir(outDir, { recursive: true })
      for (const trailFile of ['progress.jsonl', 'session.jsonl']) {
        const srcTrail = join(workDir, trailFile)
        if (await fileExists(srcTrail)) {
          try { await copyFile(srcTrail, join(outDir, trailFile)) } catch { /* best effort */ }
        }
      }
      const summary = String(row.result ?? row.error ?? '').slice(0, 4000)
      const error = final === 'failed'
        ? {
            code: 'LOCAL_FAILED',
            message: String(row.error ?? '本地任务失败').slice(0, 1800),
            summary: cleanErrorLine(row.error, '本地任务失败'),
            retryable: false,
          }
        : null
      await writeAtomicJson(join(outDir, 'result.json'), {
        task_id: hubId,
        status: final,
        summary,
        error,
        outputs: [],
        completed_at: new Date(now()).toISOString(),
      })
      rec.finished = true
      return
    }

    // Direct hub-claimed task (`via: 'hub'`): update hub task directly, never registerLocal.
    if (final === undefined && changed && (stage !== 'step' || stepDue || rec.sentStage !== 'step')) {
      await client.fallbackEvent({ task_id: hubId, stage, message: line, progress })
      rec.sent = key
      rec.sentStage = stage
      if (stage === 'step') lastStep.set(hubId, now())
    } else if (final === undefined) {
      await client.fallbackEvent({ task_id: hubId, renew: true })
    }
    if (final !== undefined || stepDue || changed) await uploadSession(row, rec, hubId)
    if (final === undefined) return
    if (final === 'cancelled') {
      await client.cancel(hubId, '本地已取消')
    } else {
      const summary = String(row.result ?? row.error ?? '').slice(0, 4000)
      await client.fallbackResult({
        task_id: hubId, status: final, summary,
        error: final === 'failed' ? { code: 'LOCAL_FAILED', message: String(row.error ?? '本地任务失败').slice(0, 1800), retryable: false } : undefined,
      })
    }
    rec.finished = true
  }

  /** Bring one row's hub task up to date. Throws on network trouble (the rest waits for the next pass). */
  async function syncRow(row) {
    // Unified task ID: a row claimed from exchange/hub NEVER registers a duplicate local_* mirror!
    if (state.remote[row.id] !== undefined || (typeof row.hubTaskId === 'string' && row.hubTaskId.trim() !== '')) {
      const remoteRec = state.remote[row.id] ?? (state.remote[row.id] = { hubTaskId: row.hubTaskId.trim(), via: 'hub', session: 0 })
      await syncRemoteRow(row, remoteRec)
      return
    }
    const id = hubTaskId(profile, row.id)
    let rec = state.tasks[row.id]
    if (rec?.gone) return
    if (rec === undefined) {
      const parent = row.parentId === undefined ? undefined : (state.remote[row.parentId]?.hubTaskId ?? state.tasks[row.parentId]?.hubId)
      await client.registerLocal({
        task_id: id, title: String(row.subject ?? row.id).slice(0, 200) || row.id, instruction: String(row.subject ?? row.id),
        executor: `dsh-self/${profile}/${row.partition}`.slice(0, 120), dsh_profile: profile, reply_to: profile, parent_task_id: parent,
        context: { router_task: row.id, partition: row.partition, level: row.level },
      })
      rec = state.tasks[row.id] = { hubId: id, sent: 'registered', session: 0 }
    }
    if (rec.finished) return
    const final = FINISHED[row.state]
    const stage = stageOf(row)
    const line = lineOf(row)
    const key = `${row.state}|${line}`
    const changed = key !== rec.sent
    const stepDue = now() - (lastStep.get(id) ?? 0) >= opts.stepEveryMs
    if (final === undefined && changed && (stage !== 'step' || stepDue || rec.sentStage !== 'step')) {
      await client.fallbackEvent({ task_id: id, stage, message: line, progress: progressOf(row) })
      rec.sent = key
      rec.sentStage = stage
      if (stage === 'step') lastStep.set(id, now())
    } else if (final === undefined) {
      await client.fallbackEvent({ task_id: id, renew: true })
    }
    if (final !== undefined || stepDue || changed) await uploadSession(row, rec)
    if (final === undefined) return
    if (final === 'cancelled') {
      await client.cancel(id, '本地已取消')
    } else {
      const summary = String(row.result ?? row.error ?? '').slice(0, 4000)
      await client.fallbackResult({
        task_id: id, status: final, summary,
        error: final === 'failed' ? { code: 'LOCAL_FAILED', message: String(row.error ?? '本地任务失败').slice(0, 1800), retryable: false } : undefined,
      })
    }
    rec.finished = true
  }

  /** One mirror pass over the router's board. */
  async function mirrorOnce() {
    if (mirrorBusy) return { skipped: true }
    mirrorBusy = true
    try {
      await load()
      const router = deps.router?.()
      if (router === undefined || typeof router.snapshot !== 'function') return { rows: 0 }
      if (resolveExchangeDir()) {
        try { await claimExchangeOnce() } catch (error) { logger.warn(`agent-hub sync: claimExchange: ${error?.message ?? error}`) }
      }
      if (opts.claimFromHub === true) {
        try { await claimHubOnce() } catch (error) { logger.warn(`agent-hub sync: claimHub: ${error?.message ?? error}`) }
      }
      const snap = await router.snapshot()
      let synced = 0
      for (const row of snap?.tasks ?? []) {
        if (typeof row?.id !== 'string' || !wanted(row, state.tasks[row.id] ?? state.remote[row.id])) continue
        try {
          await syncRow(row)
          synced++
        } catch (error) {
          // Busy (429 and the like) is not a refusal: with many tasks a rate limit used to mark
          // every row it hit as gone, and those tasks were never mirrored again.
          if (isOffline(error) || isBusy(error)) { wentOffline(error); break }
          // The hub refused this row (e.g. task gone, not ours): stop mirroring it, keep the others going.
          logger.warn(`agent-hub sync: ${row.id} not mirrored (${error?.code ?? 'error'}: ${error?.message ?? error})`)
          if (state.remote[row.id] !== undefined) state.remote[row.id].finished = true
          else state.tasks[row.id] = { ...(state.tasks[row.id] ?? { hubId: hubTaskId(profile, row.id) }), gone: true }
        }
      }
      if (offlineSince !== undefined && synced > 0) backOnline()
      const live = new Set((snap?.tasks ?? []).map(row => row.id))
      // A row the board lost while it was still open (board reset, profile moved) would stay
      // "进行中" on the hub for ever, with nobody able to clear it. Once it has been missing
      // for orphanMs, close it there. An empty board is trusted only once the router reports ready
      // or provides partitions (genuinely loaded and empty, not still booting).
      const boardTrusted = live.size > 0 || router.ready?.() === true || Array.isArray(snap?.partitions)
      if (boardTrusted && offlineSince === undefined) {
        for (const [rowId, rec] of Object.entries(state.tasks)) {
          if (live.has(rowId) || rec.finished || rec.gone) { delete rec.missingSince; continue }
          rec.missingSince ??= now()
          if (now() - rec.missingSince < opts.orphanMs) continue
          try {
            await client.cancel(rec.hubId, '本机已没有这个任务')
            rec.finished = true
          } catch (error) {
            if (isOffline(error) || isBusy(error)) { wentOffline(error); break }
            rec.gone = true
          }
        }
      }
      // Forget rows the board no longer has once they are finished on the hub.
      for (const [rowId, rec] of Object.entries(state.tasks)) if (!live.has(rowId) && (rec.finished || rec.gone)) delete state.tasks[rowId]
      for (const [rowId, rec] of Object.entries(state.remote)) if (!live.has(rowId) && rec.finished) delete state.remote[rowId]
      await save()
      return { rows: synced }
    } finally {
      mirrorBusy = false
    }
  }

  /**
   * Dead-task reconciliation & cleanup:
   *  1. Own-profile orphan reconciliation: hub tasks `local_<profile>_*` with `origin.kind === 'local'`
   *     and `dsh_profile === profile` that are absent from the local board for >= `orphanMs` are cancelled,
   *     even if `sync-<profile>.json` was wiped.
   *  2. Leader stale offline cleanup: when leader and `reapOfflineHours > 0`, local tasks that are
   *     `pending` or `quiet === true` with no activity for >= `reapOfflineHours` hours are cancelled
   *     (403 `not-creator` refusals are remembered in `state.reapRefused` so they are not retried).
   */
  async function reapOnce() {
    await load()
    const byId = new Map()
    for (const status of ['pending', 'running', 'accepted']) {
      for (const row of await client.listTasks({ status, limit: 200 }) ?? []) {
        if (typeof row?.task_id === 'string') byId.set(row.task_id, row)
      }
    }
    const openTasks = [...byId.values()]
    const router = deps.router?.()
    let boardTrusted = false
    const liveHubIds = new Set()
    if (router !== undefined && typeof router.snapshot === 'function') {
      try {
        const snap = await router.snapshot()
        const rows = snap?.tasks ?? []
        boardTrusted = rows.length > 0 || router.ready?.() === true || Array.isArray(snap?.partitions)
        for (const row of rows) {
          if (typeof row?.id === 'string') liveHubIds.add(hubTaskId(profile, row.id))
          if (typeof row?.hubTaskId === 'string') liveHubIds.add(row.hubTaskId)
        }
      } catch { boardTrusted = false }
    }

    const prefix = `local_${profile}_`
    const seenOrphans = new Set()
    const reaped = []
    const leaderMode = isLeader()
    const offlineLimitMs = opts.reapOfflineHours > 0 ? opts.reapOfflineHours * 3600_000 : 0

    for (const t of openTasks) {
      const kind = typeof t.origin === 'string' ? t.origin : t.origin?.kind
      if (kind !== 'local') continue

      // 1) Own-profile orphan reconciliation
      if (boardTrusted && t.dsh_profile === profile && t.task_id.startsWith(prefix) && !liveHubIds.has(t.task_id)) {
        seenOrphans.add(t.task_id)
        state.hubOrphans[t.task_id] ??= now()
        if (now() - state.hubOrphans[t.task_id] >= opts.orphanMs) {
          try {
            await client.cancel(t.task_id, '本机已没有这个任务（对账清理）')
            reaped.push(t.task_id)
            delete state.hubOrphans[t.task_id]
          } catch (error) {
            if (isOffline(error) || isBusy(error)) { wentOffline(error); break }
            delete state.hubOrphans[t.task_id]
          }
        }
        continue
      }

      // 2) Leader stale offline cleanup
      if (leaderMode && offlineLimitMs > 0 && (t.status === 'pending' || t.quiet === true) && !state.reapRefused[t.task_id]) {
        const times = [t.updated_at, t.session_updated_at, t.created_at].map(v => Date.parse(v ?? '')).filter(Number.isFinite)
        if (times.length === 0) continue
        const lastAt = Math.max(...times)
        if (now() - lastAt < offlineLimitMs) continue
        try {
          await client.cancel(t.task_id, `执行方离线超过 ${opts.reapOfflineHours} 小时，自动清理`)
          reaped.push(t.task_id)
        } catch (error) {
          if (isOffline(error) || isBusy(error)) { wentOffline(error); break }
          if (error?.status === 403 || error?.code === 'not-creator') {
            state.reapRefused[t.task_id] = new Date(now()).toISOString()
          }
        }
      }
    }

    if (boardTrusted) {
      for (const id of Object.keys(state.hubOrphans)) {
        if (!seenOrphans.has(id)) delete state.hubOrphans[id]
      }
    }
    for (const id of Object.keys(state.reapRefused)) {
      if (!byId.has(id)) delete state.reapRefused[id]
    }
    await save()
    return { reaped }
  }

  /** One read of the event stream; turns new events into 聊天对话 lines. */
  /** This DSH's mail only, unless it watches the whole hub (`watchAll` or leader). */
  const mine = item => opts.watchAll === true || isMine(item, controllerId(), profile)
  const inbox = () => (opts.watchAll === true || isLeader() ? {} : { inbox: 'mine', profile })

  async function streamOnce(wait = opts.waitSeconds) {
    await load()
    if (state.cursor === undefined) {
      const head = await client.events({ after: 0, wait: 0, limit: 1 })
      state.cursor = head.latest ?? 0
      await save()
      return { lines: [] }
    }
    const out = await client.events({ after: state.cursor, wait, ...inbox() })
    backOnline()
    const caught = { lines: [], shown: [] }
    if (out.reset) {
      // The stream no longer has everything after our cursor: this DSH was away longer than the
      // hub keeps events, or many tasks pushed them out. Results in that gap used to be dropped
      // with it; look them up instead. Then, if the hub's stream simply started over (its cursor
      // is behind ours), go on from its end; else read on from the oldest event it still keeps,
      // which this same answer carries.
      const ahead = state.cursor > (out.latest ?? 0)
      logger.warn(`agent-hub sync: the hub's event stream ${ahead ? 'started over' : 'no longer has every event since the last read'}; looking up results that finished meanwhile`)
      Object.assign(caught, await catchUp())
      if (ahead || (out.events ?? []).length === 0) {
        state.cursor = out.latest ?? 0
        state.readAt = new Date(now()).toISOString()
        await save()
        tell(caught.lines)
        await markDelivered(caught.shown)
        return { lines: caught.lines }
      }
    }
    // One line per task per read: its latest news. A line the 聊天对话 already got for
    // that task (the same words) is not sent again, also across a restart.
    const latest = new Map()
    const latestEvent = new Map()
    const asks = new Map() // task id -> a question / decision line still open after later news
    const finals = new Map() // task id -> the event that ended its run
    const leaderMode = isLeader()
    for (const event of out.events ?? []) {
      if (isOwnMirror(event, client.config?.controllerId, profile)) continue // our own mirror
      const isOwnMail = isMine(event, controllerId(), profile)
      if (opts.watchAll !== true && !isOwnMail) {
        // Leader sees high-signal events from other DSHs/profiles (completions, failures, questions),
        // skipping noisy created/registered/leased/progress spam.
        if (!leaderMode || !LEADER_REMOTE_KINDS.has(event.kind)) continue
      }
      if (event.kind === 'progress' && (event.stage === 'step' || event.stage === undefined)) {
        const last = lastStep.get(`stream:${event.task_id}`) ?? 0
        if (now() - last < opts.stepEveryMs) continue
      }
      const line = noticeOf(event)
      if (line === undefined) continue
      if (event.kind === 'progress' && (event.stage === 'step' || event.stage === undefined)) lastStep.set(`stream:${event.task_id}`, now())
      if (SETTLES.has(event.kind)) asks.delete(event.task_id)
      if (ASKS.test(line)) asks.set(event.task_id, line)
      latest.delete(event.task_id) // keep the map in event order
      latest.set(event.task_id, line)
      latestEvent.set(event.task_id, event)
      if (FINAL_KINDS.has(event.kind)) finals.set(event.task_id, event)
      else finals.delete(event.task_id)
    }
    // The end of a run goes out whole (summary / question / reason, files), once per
    // task and attempt, so the 聊天对话 never has to go and look, and never hears it twice.
    for (const [taskId, event] of finals) {
      // A question handed back does not count an attempt, so each one is its own event.
      const key = event.kind === 'waiting_input' ? `${taskId}#q${event.seq ?? 0}` : `${taskId}#${event.attempt ?? 0}`
      if (state.delivered[key] !== undefined) { latest.delete(taskId); continue }
      try {
        const task = await client.getTask(taskId)
        latest.set(taskId, resultLineOf(task, event))
      } catch (error) {
        if (isOffline(error)) throw error // the cursor stays: read again once the hub is back
      }
      state.delivered[key] = new Date(now()).toISOString()
    }
    const keys = Object.keys(state.delivered)
    if (keys.length > SAID_MAX) {
      keys.sort((a, b) => String(state.delivered[a]).localeCompare(String(state.delivered[b])))
      for (const key of keys.slice(0, keys.length - SAID_MAX)) delete state.delivered[key]
    }
    const lines = [...caught.lines]
    const shown = [...caught.shown]
    const pendingEntries = [] // { line, isPlainProgress }
    for (const [taskId, line] of latest) {
      // A question or decision that later news in this read would have hidden goes first
      // (unless the run's end line already carries it).
      const ask = asks.get(taskId)
      if (ask !== undefined && ask !== line && !finals.has(taskId) && state.said[`${taskId}#ask`]?.line !== ask) {
        state.said[`${taskId}#ask`] = { line: ask, at: new Date(now()).toISOString() }
        pendingEntries.push({ line: ask, isPlainProgress: false })
        shown.push(taskId)
      }
      if (state.said[taskId]?.line === line) continue
      state.said[taskId] = { line, at: new Date(now()).toISOString() }
      const ev = latestEvent.get(taskId)
      const isPlainProgress = !finals.has(taskId)
        && !ASKS.test(line)
        && ev?.kind === 'progress'
        && ev?.stage !== 'blocked'
        && ev?.stage !== 'needs_input'
      pendingEntries.push({ line, isPlainProgress })
      if ((finals.has(taskId) || ASKS.test(line)) && !shown.includes(taskId)) shown.push(taskId)
    }
    const plainProgress = pendingEntries.filter(e => e.isPlainProgress).map(e => e.line)
    if (plainProgress.length >= 3) {
      for (const entry of pendingEntries) {
        if (!entry.isPlainProgress) lines.push(entry.line)
      }
      lines.push(`进展汇总（${plainProgress.length} 项）：${plainProgress.join('；')}`)
    } else {
      for (const entry of pendingEntries) lines.push(entry.line)
    }
    const ids = Object.keys(state.said)
    if (ids.length > SAID_MAX) {
      ids.sort((a, b) => String(state.said[a].at).localeCompare(String(state.said[b].at)))
      for (const id of ids.slice(0, ids.length - SAID_MAX)) delete state.said[id]
    }
    state.cursor = out.next ?? state.cursor
    state.readAt = new Date(now()).toISOString()
    await save()
    tell(lines)
    await markDelivered(shown)
    return { lines }
  }

  function tell(lines) {
    const router = deps.router?.()
    for (const line of lines) {
      if (router !== undefined && typeof router.notice === 'function') router.notice(line)
      else logger.info(`agent-hub: ${line}`)
    }
  }

  /** Tell the hub the result / question reached this 聊天对话 (the timeline's `delivered`).
   *  Best effort: an older hub has no such route, and a miss never holds the stream up. */
  async function markDelivered(shown) {
    const router = deps.router?.()
    if (shown.length === 0 || typeof client.delivered !== 'function' || router === undefined || typeof router.notice !== 'function') return
    for (let i = 0; i < shown.length; i += 100) {
      try { await client.delivered(shown.slice(i, i + 100), profile) } catch (error) { if (!isOffline(error) && error?.status !== 404) logger.warn(`agent-hub sync: delivered: ${error?.code ?? 'error'}: ${error?.message ?? error}`) }
    }
  }

  /**
   * After a gap in the event stream: this DSH's tasks that finished (or put a question) since
   * the last good read, whose end line the 聊天对话 has not had. One line each, as the stream
   * would have sent it; a task already told is not told twice.
   */
  async function catchUp() {
    // From the last good read (a minute's overlap); a state file from before readAt was kept: the last hour.
    const read = Date.parse(state.readAt ?? '')
    const since = Number.isFinite(read) ? read - 60_000 : now() - 3600_000
    const lines = []
    const shown = []
    let more = 0
    const at = new Date(now()).toISOString()
    for (const status of CATCH_UP_STATUSES) {
      let rows
      try { rows = await client.listTasks({ status, history: 'include', limit: 200 }) } catch (error) {
        if (isOffline(error)) throw error // the cursor stays: the whole read is tried again
        logger.warn(`agent-hub sync: catch-up (${status}): ${error?.code ?? 'error'}: ${error?.message ?? error}`)
        continue
      }
      for (const row of rows ?? []) {
        const kind = typeof row?.origin === 'string' ? row.origin : row?.origin?.kind
        if (typeof row?.task_id !== 'string' || kind === 'local' || !mine(row)) continue
        const ended = Date.parse(row.finished_at ?? row.updated_at ?? '')
        if (!Number.isFinite(ended) || ended < since) continue
        const key = `${row.task_id}#${row.attempts ?? 0}`
        if (status !== 'waiting_input' && state.delivered[key] !== undefined) continue
        let task
        try { task = await client.getTask(row.task_id) } catch (error) {
          if (isOffline(error)) throw error
          continue
        }
        const line = resultLineOf(task)
        if (state.said[row.task_id]?.line === line) continue
        if (status !== 'waiting_input') state.delivered[key] = at
        state.said[row.task_id] = { line, at }
        if (lines.length >= CATCH_UP_LINES) { more++; continue }
        lines.push(line)
        shown.push(row.task_id)
      }
    }
    if (more > 0) lines.push(`另有 ${more} 个任务在这段时间结束了（task_list 可以看全部）`)
    return { lines, shown }
  }

  /**
   * Cloud tasks that went quiet: leased or running, no news (progress, stage or
   * session upload) for `stallMinutes`. A keep-alive renews the lease but is no
   * news, so a worker stuck in a loop used to sit "进行中" for hours in silence.
   * One 聊天对话 line per silence (「没有动静」), which it puts to the human; the task
   * has to move again before it is reported a second time. Tasks a DSH runs itself
   * are left to that DSH's router, which watches its own workers' logs.
   */
  async function stallOnce() {
    const limitMs = opts.stallMinutes * 60_000
    if (!(limitMs > 0)) return { lines: [] }
    await load()
    // One list per open state: a single newest-200 list left older open tasks out once there were many.
    const byId = new Map()
    for (const status of ['running', 'accepted']) {
      for (const row of await client.listTasks({ status, limit: 200 }) ?? []) if (typeof row?.task_id === 'string') byId.set(row.task_id, row)
    }
    const rows = [...byId.values()]
    const lines = []
    const active = new Set()
    for (const row of rows) {
      if (row?.status !== 'accepted' && row?.status !== 'running') continue
      const kind = typeof row.origin === 'string' ? row.origin : row.origin?.kind
      if (kind === 'local') continue
      if (!mine(row)) continue // someone else's task: their DSH tells them
      active.add(row.task_id)
      if (row.stage === 'blocked' || row.stage === 'needs_input') continue // already a question
      const last = [row.updated_at, row.session_updated_at].map(at => Date.parse(at ?? '')).filter(Number.isFinite)
      if (last.length === 0) continue
      const at = Math.max(...last)
      if (now() - at < limitMs) continue
      const mark = new Date(at).toISOString()
      if (state.stalled[row.task_id] === mark) continue
      state.stalled[row.task_id] = mark
      const who = row.agent && row.agent !== 'dsh-self' ? `（${row.agent}）` : ''
      lines.push(`「${oneLine(row.title ?? row.task_id, 60)}」${who} 没有动静：已经 ${Math.max(1, Math.floor((now() - at) / 60_000))} 分钟没有新进展`)
    }
    for (const id of Object.keys(state.stalled)) if (!active.has(id)) delete state.stalled[id]
    await save()
    const router = deps.router?.()
    for (const line of lines) {
      if (router !== undefined && typeof router.notice === 'function') router.notice(line)
      else logger.info(`agent-hub: ${line}`)
    }
    return { lines }
  }

  async function loop(name, body, pause) {
    while (!stopped) {
      try {
        await body()
        await sleep(pause())
      } catch (error) {
        if (isOffline(error)) wentOffline(error)
        else logger.warn(`agent-hub sync: ${name}: ${error?.code ?? 'error'}: ${error?.message ?? error}`)
        await sleep(Math.min(60_000, Math.max(5_000, opts.intervalMs)))
      }
    }
  }

  function sleep(ms) {
    if (ms <= 0 || stopped) return Promise.resolve()
    return new Promise((resolve) => {
      const entry = {
        timer: undefined,
        resolve: () => {
          pendingSleeps.delete(entry)
          resolve()
        },
      }
      entry.timer = setTimeout(entry.resolve, ms)
      entry.timer.unref?.()
      pendingSleeps.add(entry)
    })
  }

  function stop() {
    stopped = true
    if (exchangeTimer !== undefined) {
      clearInterval(exchangeTimer)
      exchangeTimer = undefined
    }
    for (const entry of [...pendingSleeps]) {
      clearTimeout(entry.timer)
      entry.resolve()
    }
    removeBridgeLock()
  }

  return {
    mirrorOnce,
    streamOnce,
    stallOnce,
    reapOnce,
    claimExchangeOnce,
    notifyRoleChange,
    get state() { return state },
    /** Start background loops; returns a stop function. */
    start() {
      if (exchangeTimer !== undefined) {
        clearInterval(exchangeTimer)
        exchangeTimer = undefined
      }
      stopped = false
      notifyRoleChange()
      if (opts.mirror) void loop('mirror', mirrorOnce, () => opts.intervalMs)
      if (opts.notices) void loop('stream', () => streamOnce(), () => 0)
      if (opts.notices && opts.stallMinutes > 0) void loop('stall', stallOnce, () => opts.stallCheckMs)
      if (opts.reapCheckMs > 0) void loop('reap', reapOnce, () => opts.reapCheckMs)
      const exDir = resolveExchangeDir()
      if (typeof exDir === 'string' && exDir.trim() !== '' && opts.exchangeIntervalMs > 0) {
        const tick = () => {
          if (stopped) return
          void claimExchangeOnce().catch((error) => {
            logger.warn(`agent-hub sync: claimExchange: ${error?.message ?? error}`)
          })
        }
        if (!opts.mirror) tick()
        exchangeTimer = setInterval(tick, opts.exchangeIntervalMs)
        exchangeTimer.unref?.()
      }
      return stop
    },
    stop,
  }
}
