/**
 * HTTP bridge for dsh-agent-hub (controller side of `dsh-agent/2.0`).
 *
 * Workers no longer talk to DSH: they connect straight to the standalone hub
 * (`services/dsh-hub`, port 7891). The old `/api/agent-hub/v1/*` worker routes
 * are gone. What remains are the DSH-login-guarded panel routes, with
 * the same paths and response shapes as before plus additive fields
 * (packages/client-ui-agent-hub/src/client/contract.ts):
 *
 *   GET  /api/agent-hub/admin/overview                      <- GET /v1/ctl/overview
 *   GET  /api/agent-hub/admin/agents                        <- GET /v1/ctl/agents
 *   GET  /api/agent-hub/admin/tasks?status=&agent=&limit=&history=&profile=&origin=
 *                                                           <- GET /v1/ctl/tasks
 *   GET  /api/agent-hub/admin/task?task_id=                 <- GET /v1/ctl/task
 *   GET  /api/agent-hub/admin/session?task_id=&after=&limit= <- GET /v1/ctl/session/read
 *   GET  /api/agent-hub/admin/requests?status=              <- GET /v1/ctl/requests
 *   POST /api/agent-hub/admin/ack  {task_id}  (JSON only)   <- POST /v1/ctl/ack
 *   POST /api/agent-hub/admin/cancel {task_id} (JSON only)  <- POST /v1/ctl/cancel
 *   POST /api/agent-hub/admin/answer {task_id, answer} (JSON only) <- POST /v1/ctl/answer
 *   GET  /api/agent-hub/admin/timeline?task_id=             <- GET /v1/ctl/timeline
 *   GET  /api/agent-hub/admin/metrics?hours=                <- GET /v1/ctl/metrics
 *
 * The panel's two writes: ack puts a finished task into 历史 at once; cancel stops
 * an open one (only the DSH that created it may).
 *
 * Each route fetches from the hub (hub-client.js) and re-projects the answer
 * through the same explicit whitelists as v1: no token, token hash or poll
 * secret can pass, and anything shaped like `dsha_...` / `dshc_...` in free
 * text (summary, message, history, instruction) is masked.
 *
 * Errors are `{ error: { code, message } }`:
 *   400 bad-query                    invalid query (checked before calling the hub)
 *   405 method-not-allowed           wrong method (GET, or POST for ack / cancel)
 *   415 unsupported-media-type       ack / cancel without a JSON body
 *   503 hub-unreachable              hub down, refused, DNS, TLS or timeout
 *   503 hub-not-configured | hub-token-missing | hub-token-mismatch | hub-ca-unreadable
 *   502 hub-unauthorized             the hub refused the controller token (NOT 401:
 *                                    the panel reads 401 as "log in to DSH again")
 *   502 hub-error | hub-bad-response the hub failed or answered garbage
 *   4xx <hub code>                   other hub refusals pass through (e.g. 404 task-not-found)
 *   500 internal                     unexpected; logged as a warning, no details sent
 *
 * @module host-agent-hub/bridge
 */

import { classifyError } from './error-format.js'
import { CONFIG_CODES, HubError, ID_RE, POOL_RE, TASK_ID_RE } from './hub-client.js'
import { DEFAULT_ROLE, ROLES } from './roles.js'

export const BRIDGE_BASE = '/api/agent-hub'
export const ADMIN_BASE = `${BRIDGE_BASE}/admin`

/** Task / request statuses the admin filters accept. */
export const TASK_STATUSES = ['pending', 'accepted', 'running', 'waiting_input', 'completed', 'failed', 'cancelled', 'dead']
export const REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'expired', 'all']
const TOKEN_RE = /dsh[ac]_[A-Za-z0-9_-]+/g

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

/** Status and code the panel sees for a hub-client failure. */
export function adminFailure(error) {
  if (CONFIG_CODES.has(error.code) || error.code === 'hub-unreachable') return { status: 503, code: error.code }
  if (error.fromHub && (error.status === 401 || error.status === 403)) return { status: 502, code: 'hub-unauthorized' }
  if (error.fromHub && error.status >= 500) return { status: 502, code: 'hub-error' }
  if (error.code === 'hub-bad-response') return { status: 502, code: error.code }
  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return { status: error.status, code: error.code }
  return { status: 502, code: 'hub-error' }
}

/** Wrap a handler: errors become `{ error: { code, message } }`. */
function guard(logger, label, redact, run) {
  return async (req, res) => {
    try {
      await run(req, res)
    } catch (error) {
      if (error instanceof HubError) {
        const { status, code } = adminFailure(error)
        sendJson(res, status, { error: { code, message: clean(redact(error.message), 2000) } })
        return
      }
      logger?.warn?.(`agent-hub: ${label} failed: ${clean(redact(error instanceof Error ? error.message : String(error)), 500)}`)
      sendJson(res, 500, { error: { code: 'internal', message: 'internal error' } })
    }
  }
}

/** Mask anything that looks like a hub token, and cap the length. */
function clean(value, max = 4000) {
  if (value === undefined || value === null) return undefined
  const text = String(value).replace(TOKEN_RE, m => `${m.slice(0, 5)}***`)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

const strings = list => (Array.isArray(list) ? list.filter(x => typeof x === 'string').map(x => clean(x, 200)) : [])
const num = value => (Number.isFinite(value) ? value : undefined)
const int = value => (Number.isInteger(value) ? value : undefined)
/** `{ browser: 1 }` kept as is; undefined when there is none (an older hub sends none). */
const limits = (value) => {
  if (!plainObject(value)) return undefined
  const kept = Object.entries(value).filter(([k, v]) => /^[a-z][a-z0-9-]{0,47}$/.test(k) && Number.isInteger(v) && v >= 1 && v <= 32).slice(0, 32)
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}
const text = (value, max) => (typeof value === 'string' ? clean(value, max) : undefined)
const oneOf = (value, list) => (list.includes(value) ? value : undefined)
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** A small JSON object (the task's `output` spec) with tokens masked; too big → undefined. */
function cleanObject(value, max = 8000) {
  if (!plainObject(value)) return undefined
  let json
  try { json = JSON.stringify(value) } catch { return undefined }
  if (json.length > max) return undefined
  // Token characters never include quotes or backslashes, so the JSON stays valid.
  return JSON.parse(json.replace(TOKEN_RE, m => `${m.slice(0, 5)}***`))
}

/** Whitelisted agent row (never a token or hash). */
export function adminAgent(a) {
  return {
    agent_id: text(a?.agent_id ?? a?.id, 64), platform: text(a?.platform, 200), mode: oneOf(a?.mode, ['poll', 'push']), capabilities: strings(a?.capabilities),
    max_concurrency: int(a?.max_concurrency), description: text(a?.description, 1000), revoked: a?.revoked === true,
    // Additive: a hub (or an agent record) without a role is a worker.
    role: oneOf(a?.role, ROLES) ?? DEFAULT_ROLE,
    online: a?.online === true, last_seen: text(a?.last_seen, 64), reported_status: oneOf(a?.reported_status, ['idle', 'busy']),
    status: oneOf(a?.status, ['pending', 'online', 'offline', 'left', 'revoked']), version: text(a?.version, 64), left_at: text(a?.left_at, 64),
    running_tasks: strings(a?.running_tasks), created_at: text(a?.created_at, 64),
    // Additive: scheduled pullers (AWS Quick, cron) say how often they come back.
    pull_every_seconds: int(a?.pull_every_seconds), offline_after_ms: int(a?.offline_after_ms),
    // Additive: per-capability limits ({ browser: 1 }) of a worker that does several kinds of work.
    capability_limits: limits(a?.capability_limits),
    // Additive (cloud channel): which machine / DSH profile it belongs to, and whether it is out of the default view.
    node: text(a?.node, 64), dsh_profile: text(a?.dsh_profile, 64), dormant: a?.dormant === true,
  }
}

function adminError(error) {
  if (!plainObject(error)) return undefined
  const code = text(error.code, 64)
  const message = text(error.message, 2000)
  const retryable = error.retryable === true
  const summary = classifyError(code, message, retryable).summary
  return { code, message, retryable, summary }
}

function newestIso(...values) {
  let bestMs = -Infinity
  let bestStr
  for (const v of values) {
    if (typeof v !== 'string') continue
    const s = v.trim()
    if (s === '') continue
    const parsed = Date.parse(s)
    if (Number.isFinite(parsed) && parsed > bestMs) {
      bestMs = parsed
      bestStr = text(s, 64)
    }
  }
  return bestStr
}

function adminTodos(t) {
  const raw = plainObject(t?.todos) ? t.todos : (plainObject(t?.context?.todos) ? t.context.todos : undefined)
  if (raw !== undefined) {
    const done = int(raw.done)
    const total = int(raw.total)
    const current = clean(raw.current, 200)
    const ratio = text(raw.ratio, 32) ?? (done !== undefined && total !== undefined ? `${done}/${total}` : undefined)
    if (done !== undefined || total !== undefined || current !== undefined || ratio !== undefined) {
      return { done, total, current, ratio }
    }
  }
  if (typeof t?.message === 'string') {
    const m = /^\s*\[(\d+)\/(\d+)\]\s*(.*)$/.exec(t.message)
    if (m) {
      const done = Number(m[1])
      const total = Number(m[2])
      const current = clean(m[3].trim(), 200) || undefined
      return { done, total, current, ratio: `${done}/${total}` }
    }
  }
  return undefined
}

function adminOutputs(result) {
  return (Array.isArray(result?.outputs) ? result.outputs : []).map(o => ({
    name: clean(String(o?.name ?? ''), 200), bytes: num(o?.bytes),
    type: text(o?.type, 32), description: text(o?.description, 300),
  }))
}

export const HISTORY_FILTERS = ['hide', 'include', 'only']
export const ORIGINS = ['controller', 'agent', 'local']
export const STAGES = ['received', 'started', 'step', 'blocked', 'needs_input', 'uploading']
/** One phase vocabulary for every task (services/dsh-hub/lib/lifecycle.js). */
export const PHASES = ['queued', 'claimed', 'running', 'waiting_input', 'blocked', 'suspended', 'stale', 'completed', 'failed', 'cancelled']

/** Where a task came from: who published it, and for a local one which executor runs it. */
function adminOrigin(o) {
  if (!plainObject(o)) return undefined
  return { kind: oneOf(o.kind, ORIGINS) ?? 'controller', by: text(o.by, 96), executor: text(o.executor, 128) }
}

/** Whitelisted task row for the list. */
export function adminTaskRow(t) {
  const outputs = adminOutputs(t?.result)
  return {
    task_id: text(t?.task_id, 96), parent_task_id: text(t?.parent_task_id, 96), agent: text(t?.agent, 64), assigned_to: text(t?.assigned_to, 64), type: text(t?.type, 32), title: clean(t?.title, 300),
    workspace: text(t?.workspace, 96), node: text(t?.node, 64), created_by: text(t?.created_by, 64), reply_to: text(t?.reply_to, 64),
    capability: text(t?.capability, 48), preferred_agent: text(t?.preferred_agent, 64), sticky_key: text(t?.sticky_key, 128), fallback_by: text(t?.fallback_by, 64),
    status: text(t?.status, 32), priority: text(t?.priority, 16), attempts: int(t?.attempts) ?? 0, progress: num(t?.progress), message: clean(t?.message, 500),
    created_at: text(t?.created_at, 64), lease_until: text(t?.lease_until, 64), depends_on: strings(t?.depends_on),
    // Additive (cloud channel): origin, stage and the expiry view.
    dsh_profile: text(t?.dsh_profile, 64), origin: adminOrigin(t?.origin), stage: oneOf(t?.stage, STAGES),
    updated_at: text(t?.updated_at, 64), finished_at: text(t?.finished_at, 64),
    last_activity_at: newestIso(t?.last_activity_at, t?.session_updated_at, t?.updated_at, t?.created_at),
    todos: adminTodos(t),
    acknowledged: t?.acknowledged === true, in_history: t?.in_history === true, quiet: t?.quiet === true,
    session_entries: int(t?.session_entries) ?? 0, session_updated_at: text(t?.session_updated_at, 64),
    // Additive (task lifecycle): the phase, an open question, due time, who saw / put it away.
    phase: oneOf(t?.phase, PHASES),
    question: plainObject(t?.question) ? { text: clean(t.question.text, 2000), at: text(t.question.at, 64), by: text(t.question.by, 64) } : undefined,
    answers_count: int(t?.answers_count) ?? 0,
    due_at: text(t?.due_at, 64), overdue: t?.overdue === true,
    delivered_at: text(t?.delivered_at, 64), delivered_to: text(t?.delivered_to, 160),
    acknowledged_at: text(t?.acknowledged_at, 64), acknowledged_by: text(t?.acknowledged_by, 64),
    result: !plainObject(t?.result) ? undefined : {
      status: text(t.result.status, 32), summary: clean(t.result.summary, 300), error: adminError(t.result.error),
      needs_input: clean(t.result.needs_input, 300), output_count: outputs.length,
    },
  }
}

/** Whitelisted task detail: row + instruction, inputs, history, result summary and output file names. */
export function adminTaskDetail(t) {
  const outputs = adminOutputs(t?.result)
  const row = adminTaskRow(t)
  // v1 listed input names; accept `{name}` objects too.
  const inputs = (Array.isArray(t?.inputs) ? t.inputs : []).map(i => (typeof i === 'string' ? i : i?.name)).filter(x => typeof x === 'string').map(x => clean(x, 200))
  return {
    ...row,
    instruction: clean(t?.instruction, 8000),
    inputs,
    output: cleanObject(t?.output),
    context_keys: plainObject(t?.context) ? Object.keys(t.context).slice(0, 50).map(k => clean(k, 100)) : [],
    history: (Array.isArray(t?.history) ? t.history : []).map(h => ({ at: text(h?.at, 64), event: clean(h?.event, 64), message: clean(h?.message, 500), stage: oneOf(h?.stage, STAGES), by: text(h?.by, 96), phase: oneOf(h?.phase, PHASES) })),
    answers: (Array.isArray(t?.answers) ? t.answers : []).slice(-50).map(adminAnswer),
    result: !plainObject(t?.result) ? undefined : {
      status: text(t.result.status, 32), summary: clean(t.result.summary, 4000), error: adminError(t.result.error),
      needs_input: clean(t.result.needs_input, 2000), outputs,
    },
    output_files: outputs.map(o => o.name),
  }
}

/** One question and the human's answer. */
function adminAnswer(a) {
  return { question: clean(a?.question, 2000), answer: clean(a?.answer, 4000), at: text(a?.at, 64), by: text(a?.by, 64) }
}

const ms = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined)

/** Whitelisted timeline: events with who / phase / timings, durations per phase, answers. */
export function adminTimeline(doc) {
  const d = plainObject(doc?.durations) ? doc.durations : {}
  return {
    task: adminTaskRow(doc?.task),
    archived: doc?.archived === true,
    truncated: doc?.truncated === true,
    phase: oneOf(doc?.phase, PHASES),
    durations: { queue_ms: ms(d.queue_ms), claim_ms: ms(d.claim_ms), run_ms: ms(d.run_ms), waiting_ms: ms(d.waiting_ms), total_ms: ms(d.total_ms) },
    events: (Array.isArray(doc?.events) ? doc.events : []).slice(-1000).map(e => ({
      at: text(e?.at, 64), event: clean(e?.event, 64), phase: oneOf(e?.phase, PHASES), by: text(e?.by, 96),
      stage: oneOf(e?.stage, STAGES), message: clean(e?.message, 500), elapsed_ms: ms(e?.elapsed_ms), gap_ms: ms(e?.gap_ms),
    })),
    answers: (Array.isArray(doc?.answers) ? doc.answers : []).slice(-50).map(adminAnswer),
  }
}

const METRIC_NUMBERS = ['tasks', 'open', 'completed', 'failed', 'cancelled', 'fail_rate', 'asked_human', 'ask_rate', 'fallback', 'overdue', 'retried',
  'queue_ms_p50', 'queue_ms_p90', 'run_ms_p50', 'run_ms_p90', 'total_ms_p50', 'total_ms_p90']

function metricRow(r) {
  const out = {}
  for (const key of METRIC_NUMBERS) out[key] = Number.isFinite(r?.[key]) ? r[key] : undefined
  return out
}

/** Whitelisted metrics: numbers only, per worker and in total. */
export function adminMetrics(doc) {
  return {
    since: text(doc?.since, 64), until: text(doc?.until, 64), hours: int(doc?.hours), archived_after_hours: num(doc?.archived_after_hours),
    total: metricRow(doc?.total),
    workers: (Array.isArray(doc?.workers) ? doc.workers : []).slice(0, 200).map(w => ({ worker: text(w?.worker, 160), ...metricRow(w) })),
  }
}

/** Whitelisted enrollment request (never a poll secret or its hash). */
export function adminRequest(r) {
  return {
    request_id: text(r?.request_id, 96), status: text(r?.status, 32), agent_id: text(r?.agent_id ?? r?.id, 64), platform: text(r?.platform, 200), mode: oneOf(r?.mode, ['poll', 'push']),
    capabilities: strings(r?.capabilities), max_concurrency: int(r?.max_concurrency), description: text(r?.description, 1000),
    role: oneOf(r?.role, ROLES) ?? DEFAULT_ROLE,
    from: text(r?.from, 100), requested_at: text(r?.requested_at, 64), decided_at: text(r?.decided_at, 64), reason: text(r?.reason, 500),
  }
}

/** Overview, re-projected: `{ protocol, agents, task_counts, pending_requests }`. */
export function adminOverview(o, meta = {}) {
  const counts = {}
  const raw = plainObject(o?.task_counts) ? o.task_counts : {}
  for (const status of TASK_STATUSES) if (Number.isInteger(raw[status]) && raw[status] >= 0) counts[status] = raw[status]
  const agentCounts = {}
  const rawAgents = plainObject(o?.agent_counts) ? o.agent_counts : {}
  for (const status of ['pending', 'online', 'offline', 'left', 'revoked']) {
    if (Number.isInteger(rawAgents[status]) && rawAgents[status] >= 0) agentCounts[status] = rawAgents[status]
  }
  return {
    protocol: text(o?.protocol, 64) ?? 'dsh-agent/2.0',
    agents: (Array.isArray(o?.agents) ? o.agents : []).map(adminAgent),
    task_counts: counts,
    ...(Object.keys(agentCounts).length > 0 ? { agent_counts: agentCounts } : {}),
    pending_requests: Number.isInteger(o?.pending_requests) ? o.pending_requests : 0,
    fallback_due: Number.isInteger(o?.fallback_due) ? o.fallback_due : 0,
    dormant_agents: Number.isInteger(o?.dormant_agents) ? o.dormant_agents : 0,
    leader: text(o?.leader, 64) ?? text(meta?.leaderId, 64),
    leader_online: typeof o?.leader_online === 'boolean' ? o.leader_online : (typeof meta?.leaderOnline === 'boolean' ? meta.leaderOnline : undefined),
    self_role: oneOf(meta?.selfRole, ['leader', 'follower']),
    self_controller: text(meta?.controllerId, 64),
    self_profile: text(meta?.profile, 64),
  }
}

/** One session entry as the panel shows it (the hub already redacted it). */
export function adminSessionEntry(e) {
  return {
    index: int(e?.index), at: text(e?.at, 64), role: text(e?.role, 16), name: text(e?.name, 100),
    by: text(e?.by, 128), text: clean(e?.text, 8000),
  }
}

/** `?status=&agent=&limit=&history=&profile=&origin=` → validated filter for `GET /v1/ctl/tasks`. */
export function parseTaskQuery(q) {
  const status = (q.get('status') ?? '').trim()
  const agent = (q.get('agent') ?? '').trim()
  const limitText = (q.get('limit') ?? '').trim()
  const history = (q.get('history') ?? '').trim()
  const profile = (q.get('profile') ?? '').trim()
  const origin = (q.get('origin') ?? '').trim()
  const filter = {}
  if (history !== '') {
    if (!HISTORY_FILTERS.includes(history)) throw new HubError(400, 'bad-query', `history must be one of ${HISTORY_FILTERS.join(', ')}`)
    filter.history = history
  }
  if (profile !== '') {
    if (!ID_RE.test(profile)) throw new HubError(400, 'bad-query', 'profile must be a DSH profile name')
    filter.dsh_profile = profile
  }
  if (origin !== '') {
    if (!ORIGINS.includes(origin)) throw new HubError(400, 'bad-query', `origin must be one of ${ORIGINS.join(', ')}`)
    filter.origin = origin
  }
  if (status !== '' && status !== 'all') {
    if (!TASK_STATUSES.includes(status)) throw new HubError(400, 'bad-query', `status must be one of all, ${TASK_STATUSES.join(', ')}`)
    filter.status = status
  }
  if (agent !== '') {
    if (!ID_RE.test(agent) && !POOL_RE.test(agent)) throw new HubError(400, 'bad-query', 'agent must be an agent id or pool:<capability>')
    filter.agent = agent
  }
  filter.limit = 50
  if (limitText !== '') {
    const n = Number(limitText)
    if (!Number.isInteger(n) || n < 1 || n > 200) throw new HubError(400, 'bad-query', 'limit must be an integer 1..200')
    filter.limit = n
  }
  return filter
}

/**
 * @param {{ client: ReturnType<typeof import('./hub-client.js').createHubClient>, logger?: any, profile?: string, leaderControl?: any }} deps
 * @returns {{ adminRoutes: any[] }}
 */
export function createRoutes({ client, logger, profile, leaderControl }) {
  const redact = typeof client?.redact === 'function' ? client.redact : (x => String(x))

  /** Read-only admin GET; the caller wraps it in requireLogin. */
  const adminGet = (path, label, fn) => ({
    kind: 'exact',
    path: `${ADMIN_BASE}/${path}`,
    handler: guard(logger, label, redact, async (req, res) => {
      if (req.method !== 'GET') throw new HubError(405, 'method-not-allowed', 'use GET')
      const q = new URL(req.url ?? '/', 'http://localhost').searchParams
      sendJson(res, 200, await fn(q))
    }),
  })

  const adminRoutes = [
    adminGet('overview', 'overview', async () => adminOverview(await client.overview(), leaderControl?.status?.())),
    adminGet('agents', 'admin-agents', async () => {
      const agents = (await client.listAgents()).map(adminAgent)
      return { generated_at: new Date().toISOString(), online: agents.filter(a => a.online).length, agents }
    }),
    adminGet('tasks', 'admin-tasks', async (q) => {
      const filter = parseTaskQuery(q)
      const tasks = (await client.listTasks(filter)).map(adminTaskRow)
      return {
        generated_at: new Date().toISOString(),
        filter: { status: filter.status ?? 'all', agent: filter.agent, limit: filter.limit, history: filter.history ?? 'hide', profile: filter.dsh_profile, origin: filter.origin },
        tasks,
      }
    }),
    adminGet('task', 'admin-task', async (q) => {
      const id = (q.get('task_id') ?? '').trim()
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-query', 'task_id is required')
      return { generated_at: new Date().toISOString(), task: adminTaskDetail(await client.getTask(id)) }
    }),
    adminGet('session', 'admin-session', async (q) => {
      const id = (q.get('task_id') ?? '').trim()
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-query', 'task_id is required')
      const after = smallInt(q.get('after'), 0, 1_000_000, 'after')
      const limit = smallInt(q.get('limit'), 1, 500, 'limit') ?? 200
      const doc = await client.readSession(id, { after, limit })
      const entries = (Array.isArray(doc?.entries) ? doc.entries : []).map(adminSessionEntry)
      return { generated_at: new Date().toISOString(), task_id: id, total: int(doc?.total) ?? entries.length, next: int(doc?.next), full: doc?.full === true, entries }
    }),
    adminGet('timeline', 'admin-timeline', async (q) => {
      const id = (q.get('task_id') ?? '').trim()
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-query', 'task_id is required')
      return { generated_at: new Date().toISOString(), ...adminTimeline(await client.timeline(id)) }
    }),
    adminGet('metrics', 'admin-metrics', async (q) => {
      const hours = smallInt(q.get('hours'), 1, 2160, 'hours') ?? 168
      return { generated_at: new Date().toISOString(), ...adminMetrics(await client.metrics(hours)) }
    }),
    adminGet('requests', 'admin-requests', async (q) => {
      const status = (q.get('status') ?? '').trim() || 'pending'
      if (!REQUEST_STATUSES.includes(status)) throw new HubError(400, 'bad-query', `status must be one of ${REQUEST_STATUSES.join(', ')}`)
      const requests = (await client.listRequests(status)).map(adminRequest)
      return { generated_at: new Date().toISOString(), filter: { status }, requests }
    }),
  ]
  // The one write the panel makes: put a failed task away (it is then in 历史).
  // JSON body only, so a cross-site form cannot send it (it would need a CORS preflight).
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/ack`,
    handler: guard(logger, 'admin-ack', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req)
      const id = typeof body?.task_id === 'string' ? body.task_id.trim() : ''
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-request', 'task_id is required')
      sendJson(res, 200, { task: adminTaskRow(await client.acknowledge(id)) })
    }),
  })
  // The other write: stop a task that is still open (one waiting on an answer that
  // will not come). The hub lets only the creator cancel; other refusals pass through.
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/cancel`,
    handler: guard(logger, 'admin-cancel', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req)
      const id = typeof body?.task_id === 'string' ? body.task_id.trim() : ''
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-request', 'task_id is required')
      sendJson(res, 200, { task: adminTaskRow(await client.cancel(id, '在调度台上取消')) })
    }),
  })
  // Send a failed / dead / cancelled task round again (same target, attempts reset).
  // The hub lets only the creator retry, so a task another DSH sent is refused there.
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/retry`,
    handler: guard(logger, 'admin-retry', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req)
      const id = typeof body?.task_id === 'string' ? body.task_id.trim() : ''
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-request', 'task_id is required')
      sendJson(res, 200, { task: adminTaskRow(await client.retry(id)) })
    }),
  })
  // The answer box: the user answers a worker's question; it goes back to that worker.
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/answer`,
    handler: guard(logger, 'admin-answer', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req)
      const id = typeof body?.task_id === 'string' ? body.task_id.trim() : ''
      if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-request', 'task_id is required')
      const answer = typeof body?.answer === 'string' ? body.answer.trim() : ''
      if (answer === '' || answer.length > 4000) throw new HubError(400, 'bad-request', 'answer must be 1..4000 characters')
      sendJson(res, 200, { task: adminTaskRow(await client.answer({ task_id: id, answer, profile })) })
    }),
  })
  // Batch actions: cancel / ack / retry up to 100 tasks with bounded concurrency of 5.
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/batch`,
    handler: guard(logger, 'admin-batch', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req, 16384)
      const action = typeof body?.action === 'string' ? body.action.trim() : ''
      if (!['cancel', 'ack', 'retry'].includes(action)) {
        throw new HubError(400, 'bad-request', 'action must be one of cancel, ack, retry')
      }
      if (!Array.isArray(body?.task_ids) || body.task_ids.length < 1 || body.task_ids.length > 100) {
        throw new HubError(400, 'bad-request', 'task_ids must be an array of 1..100 task ids')
      }
      const ids = []
      for (const rawId of body.task_ids) {
        const id = typeof rawId === 'string' ? rawId.trim() : ''
        if (!TASK_ID_RE.test(id)) throw new HubError(400, 'bad-request', `invalid task_id: ${clean(rawId, 64)}`)
        ids.push(id)
      }
      const reason = typeof body?.reason === 'string' && body.reason.trim() !== '' ? body.reason.trim().slice(0, 500) : undefined
      const ok = []
      const failed = []
      let cursor = 0
      const workers = Array.from({ length: Math.min(5, ids.length) }, async () => {
        while (cursor < ids.length) {
          const id = ids[cursor++]
          try {
            if (action === 'cancel') await client.cancel(id, reason || '在调度台上批量取消')
            else if (action === 'ack') await client.acknowledge(id)
            else await client.retry(id)
            ok.push(id)
          } catch (error) {
            const code = error instanceof HubError ? error.code : 'internal'
            const message = error instanceof HubError ? clean(redact(error.message), 500) : 'internal error'
            failed.push({ task_id: id, code, message })
          }
        }
      })
      await Promise.all(workers)
      sendJson(res, 200, { ok, failed })
    }),
  })
  // Leader takeover / release for multi-DSH coordination.
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/leader/takeover`,
    handler: guard(logger, 'admin-leader-takeover', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      const body = await readJsonBody(req)
      if (!leaderControl || typeof leaderControl.takeover !== 'function') {
        throw new HubError(501, 'not-supported', 'leader control is not configured')
      }
      const reason = typeof body?.reason === 'string' && body.reason.trim() !== '' ? body.reason.trim().slice(0, 500) : undefined
      const out = await leaderControl.takeover(reason)
      sendJson(res, 200, { role: out.role, leader: out.leader, local_override: out.local_override === true })
    }),
  })
  adminRoutes.push({
    kind: 'exact',
    path: `${ADMIN_BASE}/leader/release`,
    handler: guard(logger, 'admin-leader-release', redact, async (req, res) => {
      if (req.method !== 'POST') throw new HubError(405, 'method-not-allowed', 'use POST')
      if (!String(req.headers?.['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
        throw new HubError(415, 'unsupported-media-type', 'send application/json')
      }
      await readJsonBody(req)
      if (!leaderControl || typeof leaderControl.release !== 'function') {
        throw new HubError(501, 'not-supported', 'leader control is not configured')
      }
      const out = await leaderControl.release()
      sendJson(res, 200, { role: out.role, leader: out.leader })
    }),
  })
  return { adminRoutes }
}

/** `?after=` style integer within bounds, or undefined when absent. */
function smallInt(raw, min, max, name) {
  const value = (raw ?? '').trim()
  if (value === '') return undefined
  const n = Number(value)
  if (!Number.isInteger(n) || n < min || n > max) throw new HubError(400, 'bad-query', `${name} must be an integer ${min}..${max}`)
  return n
}

/** Read a small JSON request body (default at most 4 KB). */
async function readJsonBody(req, maxBytes = 4096) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new HubError(413, 'too-large', 'request body too large')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (raw.trim() === '') return {}
  try { return JSON.parse(raw) } catch { throw new HubError(400, 'bad-request', 'body is not JSON') }
}

/** Same login re-check as host-token-stats: a plugin route outranks `/api`. */
export function requireLogin(route, connection) {
  return {
    ...route,
    handler: async (req, res) => {
      const check = connection()
      const rejection = typeof check?.requestRejection === 'function' ? check.requestRejection(req) : 503
      if (rejection !== undefined) {
        res.writeHead(rejection, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end(rejection === 401 ? 'unauthorized' : rejection === 403 ? 'forbidden' : 'login service unavailable')
        return
      }
      await route.handler(req, res)
    },
  }
}
