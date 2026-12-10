/**
 * Small, locale-aware formatting helpers for the panel.
 */

import { AGENT_STATUSES } from './contract.ts'
import type { AgentStatus, AgentView, ResultError, TaskRow } from './contract.ts'
import type { Translate } from './locales.ts'

/** Milliseconds since an ISO time, or `undefined` when it does not parse. */
export function ageMs(iso: string | undefined, now: number = Date.now()): number | undefined {
  if (iso === undefined) return undefined
  const at = Date.parse(iso)
  return Number.isFinite(at) ? Math.max(0, now - at) : undefined
}

type Unit = 's' | 'm' | 'h' | 'd'

/** A non-negative span in its largest sensible unit (seconds < 60, minutes < 60, hours < 48, then days). */
function span(ms: number): { readonly unit: Unit; readonly n: number } {
  const s = Math.round(ms / 1000)
  if (s < 60) return { unit: 's', n: s }
  const m = Math.round(s / 60)
  if (m < 60) return { unit: 'm', n: m }
  const h = Math.round(m / 60)
  if (h < 48) return { unit: 'h', n: h }
  return { unit: 'd', n: Math.round(h / 24) }
}

const AGO: Readonly<Record<Unit, string>> = { s: 'ago.s', m: 'ago.m', h: 'ago.h', d: 'ago.d' }
const DUR: Readonly<Record<Unit, string>> = { s: 'dur.s', m: 'dur.m', h: 'dur.h', d: 'dur.d' }

/** "12 秒前" / "3 min ago"; `—` when unknown. */
export function relative(iso: string | undefined, t: Translate, now: number = Date.now()): string {
  const ms = ageMs(iso, now)
  if (ms === undefined) return t('value.none')
  const { unit, n } = span(ms)
  return t(AGO[unit], { n })
}

/** "12 分钟" / "12 min" since an ISO time (no "ago"); `—` when unknown. */
export function duration(iso: string | undefined, t: Translate, now: number = Date.now()): string {
  const ms = ageMs(iso, now)
  if (ms === undefined) return t('value.none')
  const { unit, n } = span(ms)
  return t(DUR[unit], { n })
}

/**
 * An agent's presence status. A dsh-agent/2.0 bridge sends `status`; an older
 * one only `revoked` / `online`, which map to revoked / online / offline.
 */
export function agentStatus(agent: Pick<AgentView, 'status' | 'online' | 'revoked'>): AgentStatus {
  const status = agent.status
  if (typeof status === 'string' && (AGENT_STATUSES as readonly string[]).includes(status)) return status
  if (agent.revoked === true) return 'revoked'
  return agent.online === true ? 'online' : 'offline'
}

/** Agents per status, and their total. */
export interface AgentCounts {
  readonly counts: Readonly<Record<AgentStatus, number>>
  readonly total: number
}

/**
 * Count agents per status: from the hub's `overview.agent_counts` when it is
 * there and usable, otherwise from the agent list (the pre-2.0 algorithm).
 * @param agents - the agent list.
 * @param hub - `overview.agent_counts`, if any.
 */
export function agentCounts(agents: readonly AgentView[], hub?: Partial<Record<AgentStatus, number>>): AgentCounts {
  const counts: Record<AgentStatus, number> = { online: 0, pending: 0, offline: 0, left: 0, revoked: 0 }
  let fromHub = false
  if (typeof hub === 'object' && hub !== null) {
    for (const status of AGENT_STATUSES) {
      const value = hub[status]
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        counts[status] = value
        fromHub = true
      }
    }
  }
  if (!fromHub) for (const agent of agents) counts[agentStatus(agent)] += 1
  const total = AGENT_STATUSES.reduce((sum, status) => sum + counts[status], 0)
  return { counts, total }
}

/** Online first, then pending, offline, left, revoked; the hub's order within each. */
export function sortAgents(agents: readonly AgentView[]): AgentView[] {
  const rank = (agent: AgentView): number => AGENT_STATUSES.indexOf(agentStatus(agent))
  return agents.map((agent, index) => ({ agent, index }))
    .sort((left, right) => rank(left.agent) - rank(right.agent) || left.index - right.index)
    .map(item => item.agent)
}

/**
 * Heartbeat text of one agent: "最后心跳 12 秒前" (or just "12 秒前" with
 * `labelled` false) while it is around; "离线 5 分钟" once it is offline or
 * left (counted from `left_at` when known, else from the last heartbeat);
 * "从未心跳" without any heartbeat.
 */
export function presence(agent: AgentView, t: Translate, now: number = Date.now(), labelled: boolean = true): string {
  const status = agentStatus(agent)
  if (status === 'offline' || status === 'left') {
    const since = status === 'left' ? (agent.left_at ?? agent.last_seen) : agent.last_seen
    if (since === undefined) return t('agent.never')
    return t('presence.offline', { time: duration(since, t, now) })
  }
  if (agent.last_seen === undefined) return t('agent.never')
  const time = relative(agent.last_seen, t, now)
  return labelled ? t('presence.seen', { time }) : time
}

/** "in 12 min" / "已过期" for a lease deadline. */
export function until(iso: string | undefined, t: Translate, now: number = Date.now()): string {
  if (iso === undefined) return t('value.none')
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return t('value.none')
  const s = Math.round((at - now) / 1000)
  if (s <= 0) return t('lease.expired')
  if (s < 60) return t('in.s', { n: s })
  const m = Math.round(s / 60)
  if (m < 60) return t('in.m', { n: m })
  return t('in.h', { n: Math.round(m / 60) })
}

/** Full local date-time for a tooltip. */
export function absolute(iso: string | undefined): string {
  if (iso === undefined) return ''
  const at = Date.parse(iso)
  return Number.isFinite(at) ? new Date(at).toLocaleString() : iso
}

/** `HH:MM:SS` local clock. */
export function clock(ms: number | undefined): string {
  if (ms === undefined) return ''
  const d = new Date(ms)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

/** 0..1 → "42%". */
export function percent(progress: number | undefined): string | undefined {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) return undefined
  return `${String(Math.round(Math.min(1, Math.max(0, progress)) * 100))}%`
}

/** 1234 → "1.2 KB". */
export function bytes(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  if (value < 1024) return `${String(value)} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

/** Human-readable error classification for task rows and NeedItem. */
export interface ErrorSummary {
  readonly text: string
  readonly retryable: boolean
  readonly hasRaw: boolean
}

const GATEWAY_STATUS_RE = /\b(520|521|522|524|502|503|504)\b/
const GATEWAY_HINT_RE = /<!doctype\s+html|<html\b|cloudflare|\bstatus\s*(?:520|521|522|524|502|503|504)\b|\bhttp\s*(?:520|521|522|524|502|503|504)\b|\b(?:520|521|522|524|502|503|504)\s*[:：-]?\s*(?:bad gateway|service unavailable|gateway|web server|origin|cloudflare|error)|bad gateway|gateway time-?out|web server is returning an unknown error/i
const RATE_LIMIT_RE = /\b429\b|rate[\s_-]*limit|too many requests/i
const AUTH_ERROR_RE = /\b401\b|\b403\b|\bunauthorized\b|\boauth\b|\bapi[\s_-]*key\b/i
const TIMEOUT_RE = /\bEXEC_TIMEOUT\b|\bETIMEDOUT\b|\btimeout\b|\btimed\s*out\b/i
const NETWORK_RE = /\bECONNREFUSED\b|\bENOTFOUND\b|\bECONNRESET\b|\bproxy\b|socket hang up|fetch failed/i
const WORKSPACE_RE = /\bWORKSPACE_MISSING\b/i

/** Strip HTML tags, collapse whitespace, take first non-empty line capped at 140 chars. */
function cleanFallbackLine(input: string): string {
  const withoutBlocks = input.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  const stripped = withoutBlocks.replace(/<[^>]+>/g, ' ')
  const lines = stripped.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(line => line !== '')
  const first = lines[0] ?? ''
  if (first.length <= 140) return first
  return `${first.slice(0, 139)}…`
}

/**
 * Produce a concise, user-readable summary of a task error without raw HTML or
 * stack-trace noise. Uses `error.summary` when provided by the hub, otherwise
 * classifies common gateway, rate-limit, auth, timeout, network, and workspace errors.
 */
export function summarizeError(error?: ResultError, fallback?: string): ErrorSummary {
  const rawMessage = typeof error?.message === 'string' && error.message.trim() !== '' ? error.message.trim() : ''
  const rawFallback = typeof fallback === 'string' && fallback.trim() !== '' ? fallback.trim() : ''
  const raw = rawMessage !== '' ? rawMessage : rawFallback
  const code = typeof error?.code === 'string' && error.code.trim() !== '' ? error.code.trim() : ''

  if (typeof error?.summary === 'string' && error.summary.trim() !== '') {
    const text = error.summary.trim()
    return { text, retryable: error.retryable, hasRaw: raw !== '' && raw !== text }
  }

  const combined = [code, rawMessage, rawFallback].filter(part => part !== '').join(' ')
  if (combined === '') {
    return { text: '', retryable: error?.retryable ?? false, hasRaw: false }
  }

  if (GATEWAY_HINT_RE.test(combined)) {
    const match = GATEWAY_STATUS_RE.exec(combined)
    const status = match?.[1] ?? '520'
    return { text: `模型网关 ${status}（上游临时异常），可重试`, retryable: true, hasRaw: true }
  }
  if (RATE_LIMIT_RE.test(combined)) {
    return { text: '触发限流（429），稍后可重试', retryable: true, hasRaw: raw !== '' }
  }
  if (AUTH_ERROR_RE.test(combined)) {
    return { text: '鉴权失败（需检查令牌或登录状态）', retryable: false, hasRaw: raw !== '' }
  }
  if (TIMEOUT_RE.test(combined)) {
    return { text: '执行超时，可重试或调大时限', retryable: true, hasRaw: raw !== '' }
  }
  if (NETWORK_RE.test(combined)) {
    return { text: '网络连接失败，可重试', retryable: true, hasRaw: raw !== '' }
  }
  if (WORKSPACE_RE.test(combined)) {
    return { text: '工作区未配置或路径不存在', retryable: false, hasRaw: raw !== '' }
  }

  const cleaned = cleanFallbackLine(raw !== '' ? raw : code)
  return {
    text: cleaned,
    retryable: error?.retryable ?? false,
    hasRaw: raw !== '' && raw !== cleaned,
  }
}

/** Activity freshness of an active task: fresh (<10m), quiet (10..20m), or stale (>=20m). */
export interface ActivityFreshness {
  readonly iso?: string
  readonly ageMs?: number
  readonly tone: 'fresh' | 'quiet' | 'stale'
}

export function activityFreshness(
  task: Partial<Pick<TaskRow, 'last_activity_at' | 'session_updated_at' | 'updated_at' | 'created_at'>>,
  now: number = Date.now(),
): ActivityFreshness {
  const iso = task.last_activity_at ?? task.session_updated_at ?? task.updated_at ?? task.created_at
  const ms = ageMs(iso, now)
  if (ms === undefined) return { iso, ageMs: undefined, tone: 'fresh' }
  const tone: ActivityFreshness['tone'] = ms < 10 * 60_000 ? 'fresh' : ms < 20 * 60_000 ? 'quiet' : 'stale'
  return { iso, ageMs: ms, tone }
}

/** Parsed todo progress of a task, from structured `task.todos` or a leading `[done/total]` / `done/total ` prefix in `task.message`. */
export interface TodoProgress {
  readonly done: number
  readonly total: number
  readonly current?: string
  readonly ratio: string
  readonly percent: number
}

const TODO_MSG_RE = /^\s*(?:\[(\d+)\s*\/\s*(\d+)\]|(\d+)\s*\/\s*(\d+)(?=\s|$))(?:\s*[:：·—–-]?\s*(.*))?$/s

export function todoProgressOf(task: Partial<Pick<TaskRow, 'todos' | 'message'>>): TodoProgress | undefined {
  const structured = task.todos
  if (structured !== undefined && typeof structured.total === 'number' && Number.isFinite(structured.total) && structured.total > 0) {
    const total = Math.floor(structured.total)
    const rawDone = typeof structured.done === 'number' && Number.isFinite(structured.done) ? Math.floor(structured.done) : 0
    const done = Math.max(0, Math.min(total, rawDone))
    const current = typeof structured.current === 'string' && structured.current.trim() !== '' ? structured.current.trim() : undefined
    const ratio = typeof structured.ratio === 'string' && structured.ratio.trim() !== '' ? structured.ratio.trim() : `${String(done)}/${String(total)}`
    return {
      done,
      total,
      ...(current !== undefined ? { current } : {}),
      ratio,
      percent: Math.round((done / total) * 100),
    }
  }
  const msg = task.message
  if (typeof msg !== 'string' || msg.trim() === '') return undefined
  const match = TODO_MSG_RE.exec(msg)
  if (match === null) return undefined
  const done = Number(match[1] ?? match[3])
  const total = Number(match[2] ?? match[4])
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0 || done < 0 || done > total) return undefined
  const rest = (match[5] ?? '').split(/\r?\n/)[0]?.trim() ?? ''
  const current = rest !== '' ? rest : undefined
  return {
    done,
    total,
    ...(current !== undefined ? { current } : {}),
    ratio: `${String(done)}/${String(total)}`,
    percent: Math.round((done / total) * 100),
  }
}
