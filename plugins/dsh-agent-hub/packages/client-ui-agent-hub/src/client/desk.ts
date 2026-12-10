/**
 * The 调度台's grouping rules, kept apart from React so they can be tested on
 * their own (tests/desk.test.mjs runs this file with Node's type stripping).
 *
 * Everything here reads the hub's rows as they come from the admin routes:
 *   - tasks fall into five lanes: 排队 → 已领取 → 进行中 → 等你回复 → 已结束;
 *   - agents are grouped by the DSH profile they belong to, dormant ones apart;
 *   - DSH's own partition workers (`dsh-self/<profile>/<partition>`) are not hub
 *     agents, so they are derived from the local tasks they hold;
 *   - tasks DSH took over itself (fallback) are listed with the reason.
 */

import type { AgentView, HistoryEvent, TaskRow, TaskStage } from './contract.ts'
import { ageMs, agentStatus, summarizeError, todoProgressOf } from './format.ts'

/** Lanes of the task list, in display order. */
export type Lane = 'queued' | 'claimed' | 'running' | 'stale' | 'suspended' | 'waiting' | 'ended'

export const LANES: readonly Lane[] = ['queued', 'claimed', 'running', 'stale', 'suspended', 'waiting', 'ended']

/** Minutes of silence after which a disconnected/local-pending task is considered stale. */
export const STALE_OFFLINE_MINUTES = 30

/** Executor id prefix of DSH's own partition workers. */
export const SELF_PREFIX = 'dsh-self'

type LaneTask = Pick<TaskRow, 'status'>
  & Partial<Pick<TaskRow, 'stage' | 'phase' | 'message' | 'quiet' | 'origin' | 'agent' | 'assigned_to' | 'last_activity_at' | 'session_updated_at' | 'updated_at' | 'created_at' | 'acknowledged' | 'in_history'>>
  & { readonly result?: { readonly status: string; readonly needs_input?: string | undefined } | undefined }

/** Whether a task is suspended (waiting on dependencies or manually parked). */
export function isSuspendedTask(task: Pick<TaskRow, 'status'> & Partial<Pick<TaskRow, 'phase' | 'stage' | 'message'>>): boolean {
  if (isFinished(task)) return false
  if (task.phase === 'suspended') return true
  return task.stage === 'blocked' && /^(?:已挂起|等待前置任务)|挂起/.test(task.message ?? '')
}

/** Whether an active task appears stale (offline executor or local pending/quiet past threshold). */
export function isStaleTask(
  task: LaneTask,
  now?: number,
  agents?: readonly AgentView[],
  staleMinutes: number = STALE_OFFLINE_MINUTES,
): boolean {
  if (isFinished(task) || task.status === 'waiting_input' || task.stage === 'needs_input' || isSuspendedTask(task)) return false
  if (task.phase === 'stale') return true
  const lastActivity = task.last_activity_at ?? task.session_updated_at ?? task.updated_at ?? task.created_at
  const thresholdMs = staleMinutes * 60_000
  if (task.origin?.kind === 'local' && (task.status === 'pending' || task.quiet === true)) {
    if (now !== undefined) {
      const ms = ageMs(lastActivity, now)
      return ms !== undefined && ms >= thresholdMs
    }
    return task.quiet === true && task.status === 'pending'
  }
  if (task.origin?.kind !== 'local' && (task.status === 'running' || task.status === 'accepted') && agents !== undefined && now !== undefined) {
    const holderId = task.assigned_to ?? task.agent
    if (holderId !== undefined && holderId !== '') {
      const holder = agents.find(agent => agent.agent_id === holderId)
      if (holder !== undefined) {
        const status = agentStatus(holder)
        if (status === 'offline' || status === 'left' || status === 'revoked') {
          const ms = ageMs(lastActivity, now)
          return ms !== undefined && ms >= thresholdMs
        }
      }
    }
  }
  return false
}

/** The lane a task belongs in. A task that asks for an answer waits on you whatever its status. */
export function laneOf(task: LaneTask, now?: number, agents?: readonly AgentView[]): Lane {
  if (task.status === 'waiting_input') return 'waiting'
  const finished = isFinished(task)
  const asks = task.stage === 'needs_input' || (task.result?.needs_input !== undefined && task.result.needs_input !== '')
  // A question someone already dealt with (put away, or past its expiry) no longer waits on anybody.
  const handled = task.acknowledged === true || task.in_history === true
  if (asks && !handled && (!finished || task.result?.status === 'partial' || task.status === 'failed')) return 'waiting'
  if (finished) return 'ended'
  if (isSuspendedTask(task)) return 'suspended'
  if (isStaleTask(task, now, agents)) return 'stale'
  if (task.status === 'pending') return 'queued'
  if (task.status === 'accepted') return 'claimed'
  return 'running'
}

/** Whether a task has ended (nothing more will run). */
export function isFinished(task: Pick<TaskRow, 'status'>): boolean {
  return task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled' || task.status === 'dead'
}

/**
 * How a task in 等你回复 is cleared from the desk: a finished one is put away (ack,
 * it moves to 历史); one still open is cancelled (its worker stops).
 */
export function clearActionOf(task: Pick<TaskRow, 'status'>): 'ack' | 'cancel' {
  return isFinished(task) ? 'ack' : 'cancel'
}

/**
 * Why a task needs the user now, or undefined:
 *   - `answer`: a worker asked a question (the 等你回复 lane);
 *   - `failed`: it failed or used up its retries and nobody has put it away yet
 *     (retry it, or put it away).
 * Before, a failed task sat folded inside 已结束 where nobody saw it.
 */
export type NeedKind = 'answer' | 'failed'

export function needOf(task: Pick<TaskRow, 'status' | 'stage'> & { readonly result?: { readonly status: string; readonly needs_input?: string | undefined } | undefined } & Partial<Pick<TaskRow, 'acknowledged' | 'in_history'>>): NeedKind | undefined {
  if (laneOf(task) === 'waiting') return 'answer'
  const handled = task.acknowledged === true || task.in_history === true
  if (!handled && (task.status === 'failed' || task.status === 'dead')) return 'failed'
  return undefined
}

/** Tasks that need the user, questions first, then failures; newest first inside each. */
export function needsYou(tasks: readonly TaskRow[]): TaskRow[] {
  const at = (task: TaskRow): string => task.updated_at ?? task.finished_at ?? task.created_at
  const rank = (task: TaskRow): number => (needOf(task) === 'answer' ? 0 : 1)
  return tasks.filter(task => needOf(task) !== undefined).sort((a, b) => rank(a) - rank(b) || at(b).localeCompare(at(a)))
}

/** Lanes in the order the desk shows them: what moves first, stale alerts, the queue next, suspended and ended last. */
export const DESK_LANES: readonly Lane[] = ['running', 'claimed', 'stale', 'queued', 'suspended', 'ended']

/**
 * Whether a task matches what was typed in the search box: every word must appear
 * in its title, id, agent, executor or profile (case-insensitive).
 */
export function matchesQuery(task: Pick<TaskRow, 'task_id' | 'title' | 'agent'> & Partial<Pick<TaskRow, 'assigned_to' | 'dsh_profile' | 'message'>> & { readonly origin?: { readonly executor?: string | undefined } | undefined }, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(word => word !== '')
  if (words.length === 0) return true
  const hay = [task.title, task.task_id, task.agent, task.assigned_to, task.dsh_profile, task.origin?.executor, task.message]
    .filter((part): part is string => typeof part === 'string' && part !== '').join(' ').toLowerCase()
  return words.every(word => hay.includes(word))
}

/** Whether the desk can send a task round again (the hub's retry: failed, dead or cancelled). */
export function retryable(task: Pick<TaskRow, 'status'>): boolean {
  return task.status === 'failed' || task.status === 'dead' || task.status === 'cancelled'
}

/** Tasks per lane, newest activity first inside a lane. */
export function lanesOf(tasks: readonly TaskRow[], now?: number, agents?: readonly AgentView[]): Record<Lane, TaskRow[]> {
  const out: Record<Lane, TaskRow[]> = { queued: [], claimed: [], running: [], stale: [], suspended: [], waiting: [], ended: [] }
  for (const task of tasks) out[laneOf(task, now, agents)].push(task)
  const at = (task: TaskRow): string => task.last_activity_at ?? task.updated_at ?? task.finished_at ?? task.created_at
  for (const lane of LANES) out[lane].sort((a, b) => at(b).localeCompare(at(a)))
  // Queued work reads best oldest first: that is the order it will be taken.
  out.queued.reverse()
  return out
}

/** One group of agents under a DSH profile (or under the machine when no profile was given). */
export interface AgentGroup {
  readonly key: string
  /** `profile`: a DSH profile name; `node`: only a machine name was given; `none`: neither. */
  readonly kind: 'profile' | 'node' | 'none'
  readonly agents: readonly AgentView[]
}

/**
 * Live agents grouped by profile (groups sorted by name, the unlabelled group
 * last), and the dormant ones apart.
 */
export function agentGroups(agents: readonly AgentView[]): { groups: AgentGroup[]; dormant: AgentView[] } {
  const live = new Map<string, { kind: AgentGroup['kind']; agents: AgentView[] }>()
  const dormant: AgentView[] = []
  for (const agent of agents) {
    if (agent.dormant === true || agent.revoked) {
      dormant.push(agent)
      continue
    }
    const kind: AgentGroup['kind'] = agent.dsh_profile !== undefined && agent.dsh_profile !== '' ? 'profile'
      : agent.node !== undefined && agent.node !== '' ? 'node' : 'none'
    const key = kind === 'profile' ? agent.dsh_profile ?? '' : kind === 'node' ? agent.node ?? '' : ''
    const id = `${kind}:${key}`
    const slot = live.get(id) ?? { kind, agents: [] }
    slot.agents.push(agent)
    live.set(id, slot)
  }
  const rank = { profile: 0, node: 1, none: 2 } as const
  const groups = [...live.entries()]
    .map(([id, slot]) => ({ key: id.slice(id.indexOf(':') + 1), kind: slot.kind, agents: slot.agents }))
    .sort((a, b) => rank[a.kind] - rank[b.kind] || a.key.localeCompare(b.key))
  return { groups, dormant }
}

/** A DSH partition worker, seen through the local tasks it holds. */
export interface SelfWorker {
  /** `dsh-self/<profile>/<partition>`. */
  readonly id: string
  readonly profile: string | undefined
  readonly partition: string | undefined
  /** Its unfinished tasks. */
  readonly tasks: readonly TaskRow[]
  /** Tasks it is really on now: claimed or running, and not gone quiet. */
  readonly busy: number
  /** Tasks waiting for it to come back online: the hub put them back in the queue. */
  readonly waiting: number
  /** Unfinished tasks whose DSH has not reported for a while. */
  readonly quiet: number
}

/**
 * Whether a local task is waiting for its executor rather than being run by it.
 *
 * The hub keeps a task a DSH runs itself as `running` while the executor renews
 * its lease; once it stops (the executor went offline) the task goes back to
 * `pending` with an `executor-offline` note. A task still leased but past its
 * lease (`quiet`) is not being worked on either. Counting either as work in
 * progress is how an offline executor showed "正在干 1 件".
 */
export function waitingForExecutor(task: Pick<TaskRow, 'status' | 'quiet'> & { readonly origin?: { readonly kind?: string } }): boolean {
  if (task.origin?.kind !== 'local') return false
  return task.status === 'pending' || task.quiet === true
}

/** Split `dsh-self/<profile>/<partition>`; anything else gives no parts. */
export function selfParts(id: string): { profile?: string; partition?: string } {
  const parts = id.split('/')
  if (parts[0] !== SELF_PREFIX) return {}
  return { profile: parts[1] === '' ? undefined : parts[1], partition: parts.slice(2).join('/') || undefined }
}

/** DSH's own workers that hold unfinished local tasks, by profile then partition. */
export function selfWorkers(tasks: readonly TaskRow[]): Map<string, SelfWorker[]> {
  const byId = new Map<string, TaskRow[]>()
  for (const task of tasks) {
    if (task.origin?.kind !== 'local' || laneOf(task) === 'ended') continue
    const id = task.origin.executor ?? task.assigned_to ?? SELF_PREFIX
    byId.set(id, [...(byId.get(id) ?? []), task])
  }
  const out = new Map<string, SelfWorker[]>()
  for (const [id, held] of [...byId.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const { profile, partition } = selfParts(id)
    const waiting = held.filter(task => waitingForExecutor(task))
    const busy = held.filter(task => !waitingForExecutor(task) && (task.status === 'accepted' || task.status === 'running'))
    const worker: SelfWorker = {
      id, profile: profile ?? held[0]?.dsh_profile, partition, tasks: held,
      busy: busy.length, waiting: waiting.length, quiet: held.filter(task => task.quiet === true).length,
    }
    const key = worker.profile ?? ''
    out.set(key, [...(out.get(key) ?? []), worker])
  }
  return out
}

/** Why DSH ran a task itself, from its fallback history entry. */
export type FallbackReason = 'nobody-online' | 'waited-out' | 'other'

/** Tasks DSH took over (not the ones it registered as its own from the start). */
export function fallbackTasks(tasks: readonly TaskRow[]): TaskRow[] {
  return tasks.filter(task => task.origin?.kind !== 'local' && task.fallback_by !== undefined && task.fallback_by !== '')
}

/** Read the reason out of a `fallback` history message (the hub writes it in English). */
export function fallbackReason(history: readonly HistoryEvent[]): FallbackReason | undefined {
  const entry = [...history].reverse().find(event => event.event === 'fallback')
  if (entry === undefined) return undefined
  const text = entry.message ?? ''
  if (/no worker .*online/i.test(text)) return 'nobody-online'
  if (/nobody took it in time/i.test(text)) return 'waited-out'
  return 'other'
}

/**
 * Timeline of a task, newest first: every entry with something to say. A
 * `progress` entry without a stage or message (an old client's keep-alive)
 * is left out, and a run of plain steps with the same message keeps one.
 */
export function timeline(history: readonly HistoryEvent[]): HistoryEvent[] {
  const out: HistoryEvent[] = []
  for (const event of history) {
    const empty = (event.message === undefined || event.message === '') && event.stage === undefined
    if (event.event === 'progress' && empty) continue
    const last = out.at(-1)
    if (last !== undefined && event.event === 'progress' && last.event === 'progress' && event.stage === last.stage && event.message === last.message) continue
    out.push(event)
  }
  return out.reverse()
}

/**
 * Who registered a task to run it itself, read from the hub's `registered`
 * history entry ("<controller> runs it itself (<executor>)").
 */
export function registeredBy(event: Pick<HistoryEvent, 'event' | 'message'>): { by: string; executor?: string } | undefined {
  if (event.event !== 'registered') return undefined
  const match = /^(\S+) runs it itself(?: \((.+)\))?$/.exec(event.message ?? '')
  if (match === null) return undefined
  return match[2] === undefined ? { by: match[1] ?? '' } : { by: match[1] ?? '', executor: match[2] }
}

/** Stage of a task worth naming on its row. */
export function stageOf(task: Pick<TaskRow, 'stage' | 'status'>): TaskStage | undefined {
  if (task.status === 'pending' || task.status === 'completed' || task.status === 'cancelled') return undefined
  return task.stage
}

/** Clean secondary note for a task row: classified errors for failures, no raw tool noise on queued/stale, current todo step for running. */
export function cleanTaskNote(
  task: Pick<TaskRow, 'status'>
    & Partial<Pick<TaskRow, 'stage' | 'phase' | 'message' | 'quiet' | 'origin' | 'agent' | 'assigned_to' | 'todos' | 'last_activity_at' | 'session_updated_at' | 'updated_at' | 'created_at' | 'acknowledged' | 'in_history' | 'result'>>,
  now?: number,
  agents?: readonly AgentView[],
): string | undefined {
  if (task.status === 'failed' || task.status === 'dead' || task.result?.error !== undefined) {
    const text = summarizeError(task.result?.error, task.result?.summary ?? task.message).text
    return text !== '' ? text : undefined
  }
  const lane = laneOf(task, now, agents)
  if (lane === 'queued' || lane === 'stale') {
    const msg = task.message?.trim() ?? ''
    if (msg === '' || msg.startsWith('正在用 ')) return undefined
    return msg
  }
  if (lane === 'running' || lane === 'claimed') {
    const todo = todoProgressOf(task)
    if (todo?.current !== undefined && todo.current !== '') return todo.current
  }
  if (task.result !== undefined) {
    const text = (task.result.needs_input ?? task.result.summary ?? '').trim()
    if (text !== '') return text
  }
  const msg = task.message?.trim() ?? ''
  return msg !== '' ? msg : undefined
}

/** Concise device/profile label of a task. */
export function deviceOf(
  task: Pick<TaskRow, 'agent'> & Partial<Pick<TaskRow, 'node' | 'dsh_profile' | 'assigned_to' | 'origin'>>,
): string {
  if (task.node !== undefined && task.node.trim() !== '') return task.node.trim()
  if (task.dsh_profile !== undefined && task.dsh_profile.trim() !== '') return task.dsh_profile.trim()
  const executor = task.origin?.executor
  if (executor !== undefined && executor !== '') {
    const { profile } = selfParts(executor)
    if (profile !== undefined && profile !== '') return profile
  }
  if (task.assigned_to !== undefined && task.assigned_to.trim() !== '') return task.assigned_to.trim()
  return task.agent
}

/** One device pill in the dispatch desk filter strip. */
export interface DeviceFilter {
  readonly key: string
  readonly label: string
  readonly online: boolean
  readonly active: number
  readonly total: number
}

/** Aggregate devices from tasks and agents for the desk filter strip. */
export function deviceFiltersOf(tasks: readonly TaskRow[], agents: readonly AgentView[], now?: number): DeviceFilter[] {
  const map = new Map<string, { label: string; online: boolean; active: number; total: number }>()
  const ensure = (key: string): { label: string; online: boolean; active: number; total: number } => {
    let entry = map.get(key)
    if (entry === undefined) {
      entry = { label: key, online: false, active: 0, total: 0 }
      map.set(key, entry)
    }
    return entry
  }
  const onlineKeys = new Set<string>()
  for (const agent of agents) {
    const isOnline = agentStatus(agent) === 'online'
    if (isOnline) {
      if (agent.node !== undefined && agent.node.trim() !== '') onlineKeys.add(agent.node.trim())
      if (agent.dsh_profile !== undefined && agent.dsh_profile.trim() !== '') onlineKeys.add(agent.dsh_profile.trim())
      if (agent.agent_id !== '') onlineKeys.add(agent.agent_id)
    }
    if (agent.dormant === true || agent.revoked) continue
    const primary = (agent.node !== undefined && agent.node.trim() !== '' ? agent.node.trim() : '')
      || (agent.dsh_profile !== undefined && agent.dsh_profile.trim() !== '' ? agent.dsh_profile.trim() : '')
      || agent.agent_id
    if (primary !== '') {
      const entry = ensure(primary)
      if (isOnline) entry.online = true
    }
  }
  for (const task of tasks) {
    const key = deviceOf(task)
    if (key === '') continue
    const entry = ensure(key)
    entry.total += 1
    const lane = laneOf(task, now, agents)
    if (lane === 'running' || lane === 'claimed' || lane === 'queued' || lane === 'waiting') {
      entry.active += 1
    }
    if (onlineKeys.has(key)) entry.online = true
  }
  return [...map.entries()]
    .map(([key, item]) => ({ key, label: item.label, online: item.online, active: item.active, total: item.total }))
    .sort((a, b) => Number(b.online) - Number(a.online) || b.active - a.active || b.total - a.total || a.key.localeCompare(b.key))
}

/** Nest subtasks under their parent when the parent exists in the same task list (with cycle guard). */
export function taskTreeOf(tasks: readonly TaskRow[]): { roots: TaskRow[]; childrenByParent: Map<string, TaskRow[]> } {
  const byId = new Map<string, TaskRow>()
  for (const task of tasks) byId.set(task.task_id, task)
  const roots: TaskRow[] = []
  const childrenByParent = new Map<string, TaskRow[]>()
  for (const task of tasks) {
    const parentId = task.parent_task_id
    if (parentId !== undefined && parentId !== '' && parentId !== task.task_id && byId.has(parentId)) {
      let cursor: string | undefined = parentId
      let cycle = false
      const seen = new Set<string>([task.task_id])
      while (cursor !== undefined && cursor !== '') {
        if (seen.has(cursor)) { cycle = true; break }
        seen.add(cursor)
        cursor = byId.get(cursor)?.parent_task_id
      }
      if (!cycle) {
        const list = childrenByParent.get(parentId) ?? []
        list.push(task)
        childrenByParent.set(parentId, list)
        continue
      }
    }
    roots.push(task)
  }
  return { roots, childrenByParent }
}

/** A task the user can answer from the desk: a cloud task with a question open (local ones answer in their 聊天对话). */
export function answerable(task: Pick<TaskRow, 'status' | 'stage' | 'origin'> & Partial<Pick<TaskRow, 'question' | 'phase'>>): boolean {
  if (task.origin?.kind === 'local') return false
  if (task.status === 'waiting_input') return true
  return task.question !== undefined && (task.status === 'accepted' || task.status === 'running')
}

/** ms -> a short duration: 45 秒, 12 分, 3.5 小时, 2.1 天 (the number and its unit key). */
export function durationParts(ms: number | undefined): { value: string; unit: 's' | 'm' | 'h' | 'd' } | undefined {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return undefined
  const s = ms / 1000
  if (s < 60) return { value: String(Math.round(s)), unit: 's' }
  if (s < 3600) return { value: String(Math.round(s / 60)), unit: 'm' }
  if (s < 86400) return { value: (s / 3600).toFixed(s < 36000 ? 1 : 0), unit: 'h' }
  return { value: (s / 86400).toFixed(1), unit: 'd' }
}

/** A rate (0..1) as a whole percentage, or undefined. */
export function percentOf(rate: number | undefined): string | undefined {
  return rate === undefined || !Number.isFinite(rate) ? undefined : `${Math.round(rate * 100)}%`
}
