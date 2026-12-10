/**
 * Shapes of the read-only admin routes served by `dsh-host-agent-hub`
 * (packages/host-agent-hub/bridge.js). Every projection there is a whitelist:
 * no token, tokenHash or poll-secret hash is ever part of these documents.
 */

/** Task lifecycle (hub.js). */
export type TaskStatus = 'pending' | 'accepted' | 'running' | 'waiting_input' | 'completed' | 'failed' | 'cancelled' | 'dead'

/** Display order of the task statuses. */
export const TASK_STATUSES: readonly TaskStatus[] = ['pending', 'accepted', 'running', 'waiting_input', 'completed', 'failed', 'cancelled', 'dead']

/** Enrollment request lifecycle (hub.js). */
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'expired'

/**
 * Worker presence (protocol v2 §9, services/dsh-hub README §6.1):
 *   pending  approved, token not collected yet;
 *   online   heartbeat / poll / event / result within `offlineAfterMs` (90 s);
 *   offline  silent for longer (or never showed up after collecting the token);
 *   left     called `POST /v1/leave` and has not come back;
 *   revoked  revoked by a controller.
 */
export type AgentStatus = 'pending' | 'online' | 'offline' | 'left' | 'revoked'

/** Display and sort order of the agent statuses: online first, revoked last. */
export const AGENT_STATUSES: readonly AgentStatus[] = ['online', 'pending', 'offline', 'left', 'revoked']

/** One agent as the admin routes show it (bridge.js `adminAgent`). */
export interface AgentView {
  agent_id: string
  platform?: string
  mode?: 'poll' | 'push'
  capabilities: string[]
  max_concurrency?: number
  description?: string
  revoked: boolean
  online: boolean
  last_seen?: string
  reported_status?: 'idle' | 'busy'
  /**
   * Presence (dsh-agent/2.0). Absent from an older host bridge: the panel then
   * infers it from `revoked` / `online` (format.ts `agentStatus`).
   */
  status?: AgentStatus
  /** The worker's `client_version` from its last heartbeat. */
  version?: string
  /**
   * When the worker left (`POST /v1/leave`). Passed by bridge.js `adminAgent`;
   * optional because an older hub or bridge does not send it.
   */
  left_at?: string
  running_tasks: string[]
  created_at?: string
  /** Machine the agent runs on (registration). */
  node?: string
  /** Local DSH profile the agent belongs to (agents/<id>.json `dshProfile`). */
  dsh_profile?: string
  /** Revoked, or silent longer than the hub's dormant window (3 days): out of the default list. */
  dormant?: boolean
}

/** `GET /api/agent-hub/admin/overview` (hub.overview()). */
export interface Overview {
  protocol: string
  agents: AgentView[]
  task_counts: Partial<Record<TaskStatus, number>>
  /**
   * Agents per presence status. Passed by bridge.js `adminOverview` (only
   * non-negative integers for the five statuses); without it (older hub or
   * bridge) the panel counts the agent list itself (format.ts `agentCounts`).
   */
  agent_counts?: Partial<Record<AgentStatus, number>>
  pending_requests: number
  /** Tasks DSH may do itself now (no worker for them online, or busy too long). */
  fallback_due?: number
  /** Agents in 已停用. */
  dormant_agents?: number
  /** Current leader controller id. */
  leader?: string
  /** Whether the current leader controller is online. */
  leader_online?: boolean
  /** This DSH instance's coordination role. */
  self_role?: 'leader' | 'follower'
  /** This DSH instance's controller id. */
  self_controller?: string
  /** This DSH instance's profile name. */
  self_profile?: string
}

/** `GET /api/agent-hub/admin/agents`. */
export interface AgentsDoc {
  generated_at: string
  online: number
  agents: AgentView[]
}

/** Structured failure attached to a result. */
export interface ResultError {
  code?: string
  message?: string
  summary?: string
  retryable: boolean
}

/** Compact progress summary of a task's todo checklist. */
export interface TodoSummary {
  done: number
  total: number
  current?: string
  ratio?: string
}

/** One output file of a result (bytes stay on the host). */
export interface OutputFile {
  name: string
  bytes?: number
  type?: string
  description?: string
}

/** One row of the task list. */
export interface TaskRow {
  task_id: string
  agent: string
  assigned_to?: string
  /** Sticky routing: the worker this pool task goes to first. */
  preferred_agent?: string
  sticky_key?: string
  type: string
  title: string
  status: TaskStatus
  priority: 'low' | 'normal' | 'high'
  attempts: number
  progress?: number
  message?: string
  created_at: string
  lease_until?: string
  depends_on: string[]
  /** Controller that ran it itself when no worker took it. */
  fallback_by?: string
  /** Local DSH profile it belongs to. */
  dsh_profile?: string
  /** Who published it; `local` = a DSH ran it itself and only reports it here. */
  origin?: TaskOrigin
  /** Last reported stage of the executor. */
  stage?: TaskStage
  updated_at?: string
  finished_at?: string
  /** A failed task someone put away (it is then in 历史). */
  acknowledged?: boolean
  /** Past its expiry window: only in 历史. */
  in_history?: boolean
  /** A local task whose DSH has not reported for a while (it is never failed for that). */
  quiet?: boolean
  /** Number of session entries stored for it. */
  session_entries?: number
  /** One phase for every task (services/dsh-hub/lib/lifecycle.js); absent from an older hub. */
  phase?: TaskPhase
  /** A question a worker put that waits on the user. */
  question?: { text?: string; at?: string; by?: string }
  /** How many of its questions were answered. */
  answers_count?: number
  /** When it counts as overdue, and whether it is. */
  due_at?: string
  overdue?: boolean
  /** When its result / question reached the publishing DSH's 聊天对话, and which one. */
  delivered_at?: string
  delivered_to?: string
  /** Who put it away, and when. */
  acknowledged_at?: string
  acknowledged_by?: string
  /** Parent task id when this task is a subtask. */
  parent_task_id?: string
  /** Workspace path or id associated with the task. */
  workspace?: string
  /** Machine / node label the task belongs to. */
  node?: string
  /** Controller or user that created the task. */
  created_by?: string
  /** Target conversation / channel to reply to. */
  reply_to?: string
  /** Structured checklist progress. */
  todos?: TodoSummary
  /** Last observed executor activity timestamp (ISO). */
  last_activity_at?: string
  /** Last stored session entry timestamp (ISO). */
  session_updated_at?: string
  result?: {
    status: 'completed' | 'failed' | 'partial'
    summary?: string
    error?: ResultError
    needs_input?: string
    output_count: number
  }
}

/** The task lifecycle phases, in order. */
export type TaskPhase = 'queued' | 'claimed' | 'running' | 'waiting_input' | 'blocked' | 'suspended' | 'stale' | 'completed' | 'failed' | 'cancelled'

export const TASK_PHASES: readonly TaskPhase[] = ['queued', 'claimed', 'running', 'waiting_input', 'blocked', 'suspended', 'stale', 'completed', 'failed', 'cancelled']

/** Response of `POST /api/agent-hub/admin/batch`. */
export interface BatchResult {
  ok: string[]
  failed: Array<{ task_id: string; code: string; message: string }>
}

/** Response of `POST /api/agent-hub/admin/leader/takeover` and `/leader/release`. */
export interface LeaderActionResult {
  role: 'leader' | 'follower'
  leader: string
  local_override?: boolean
}

/** One question and the user's answer. */
export interface AnswerView {
  question?: string
  answer?: string
  at?: string
  by?: string
}

/** One step of a task's life (`GET /api/agent-hub/admin/timeline`). */
export interface TimelineEvent {
  at?: string
  event?: string
  phase?: TaskPhase
  by?: string
  stage?: TaskStage
  message?: string
  elapsed_ms?: number
  gap_ms?: number
}

/** `GET /api/agent-hub/admin/timeline?task_id=`. */
export interface TimelineDoc {
  generated_at: string
  task: TaskRow
  archived: boolean
  truncated: boolean
  phase?: TaskPhase
  durations: { queue_ms?: number; claim_ms?: number; run_ms?: number; waiting_ms?: number; total_ms?: number }
  events: TimelineEvent[]
  answers: AnswerView[]
}

/** Numbers of one worker (or all) over a window. Times in ms. */
export interface MetricRow {
  tasks?: number
  open?: number
  completed?: number
  failed?: number
  cancelled?: number
  fail_rate?: number
  asked_human?: number
  ask_rate?: number
  fallback?: number
  overdue?: number
  retried?: number
  queue_ms_p50?: number
  queue_ms_p90?: number
  run_ms_p50?: number
  run_ms_p90?: number
  total_ms_p50?: number
  total_ms_p90?: number
}

/** `GET /api/agent-hub/admin/metrics?hours=`. */
export interface MetricsDoc {
  generated_at: string
  since?: string
  until?: string
  hours?: number
  archived_after_hours?: number
  total: MetricRow
  workers: (MetricRow & { worker: string })[]
}

/** Executor stages (progress.jsonl `stage`). */
export type TaskStage = 'received' | 'started' | 'step' | 'blocked' | 'needs_input' | 'uploading'

export const TASK_STAGES: readonly TaskStage[] = ['received', 'started', 'step', 'blocked', 'needs_input', 'uploading']

export interface TaskOrigin {
  kind: 'controller' | 'agent' | 'local'
  by?: string
  /** For a local task: `dsh-self/<profile>/<partition>`. */
  executor?: string
}

/** `GET /api/agent-hub/admin/tasks`. */
export interface TasksDoc {
  generated_at: string
  filter: { status: string; agent?: string; limit: number; history?: HistoryView }
  tasks: TaskRow[]
}

/** One history event of a task. */
export interface HistoryEvent {
  at?: string
  event?: string
  message?: string
  stage?: TaskStage
  /** Who did it (a controller, a worker, or `hub`); absent from an older hub. */
  by?: string
  /** The phase after it. */
  phase?: TaskPhase
}

/** Task detail (`GET /api/agent-hub/admin/task?task_id=`). */
export interface TaskDetail extends Omit<TaskRow, 'result'> {
  instruction?: string
  inputs: string[]
  output?: Record<string, unknown>
  context_keys: string[]
  history: HistoryEvent[]
  /** The questions answered so far, oldest first. */
  answers?: AnswerView[]
  result?: {
    status: 'completed' | 'failed' | 'partial'
    summary?: string
    error?: ResultError
    needs_input?: string
    outputs: OutputFile[]
  }
  output_files: string[]
}

/** `GET /api/agent-hub/admin/task`. */
export interface TaskDoc {
  generated_at: string
  task: TaskDetail
}

/** One enrollment request. */
export interface RequestView {
  request_id: string
  status: RequestStatus
  agent_id: string
  platform?: string
  mode?: 'poll' | 'push'
  capabilities: string[]
  max_concurrency?: number
  description?: string
  from?: string
  requested_at: string
  decided_at?: string
  reason?: string
}

/** `GET /api/agent-hub/admin/requests`. */
export interface RequestsDoc {
  generated_at: string
  filter: { status: string }
  requests: RequestView[]
}

/** Task-list filter the page keeps. */
/** Which tasks a list shows: the default view, only the expired ones, or both. */
export type HistoryView = 'hide' | 'only' | 'include'

export interface TaskFilter {
  status: TaskStatus | 'all'
  agent: string
  limit: number
  /** Absent = `hide` (the hub's default). */
  history?: HistoryView
}

/** One entry of a task's stored session (already redacted by the hub). */
export interface SessionEntry {
  index?: number
  at?: string
  role?: string
  name?: string
  by?: string
  text?: string
}

export interface SessionDoc {
  generated_at: string
  task_id: string
  total: number
  next?: number
  full: boolean
  entries: SessionEntry[]
}
