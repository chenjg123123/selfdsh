/**
 * Error classification and concise human-readable summaries for agent-hub.
 *
 * Turns noisy upstream errors (Cloudflare 520 HTML pages, gateway 5xx, 429 rate
 * limits, auth failures, timeouts, network drops, missing workspaces) into
 * clean single-line Chinese summaries suitable for the desk panel and 聊天对话.
 *
 * @module host-agent-hub/error-format
 */

const HTML_RE = /<!DOCTYPE\s+html|<html\b|<head\b|<body\b/i
const STATUS_5XX_NAMED_RE = /(?:Status|HTTP|Error(?:\s+code)?)\s*[:=]?\s*(5\d{2})\b/i
const STATUS_5XX_TITLE_RE = /<title>[^<]*\b(5\d{2})\b/i
const STATUS_5XX_CODE_RE = /\b(520|521|522|524|502|503|504)\b/
const GATEWAY_TEXT_RE = /\b(?:Bad Gateway|Gateway Timeout|Web server is returning an unknown error|Cloudflare)\b/i

const RATE_LIMIT_RE = /\b429\b|rate[\s_-]?limit|too\s+many\s+requests/i
const AUTH_RE = /\b(?:401|403)\b|unauthorized|invalid[\s_-]?api[\s_-]?key|oauth|token[\s_-]?expired/i
const TIMEOUT_RE = /EXEC_TIMEOUT|ETIMEDOUT(?:_HUB)?|\btimed?\s*out\b|deadline[\s_-]?exceeded|\btimeout\b/i
const NETWORK_RE = /ECONNREFUSED|ENOTFOUND|ECONNRESET|EAI_AGAIN|hub-unreachable|\bproxy\b/i
const WORKSPACE_RE = /WORKSPACE_MISSING|WORKSPACE_NOT_SPECIFIED/i

const GENERIC_CODES = new Set(['NONE', 'ERROR', 'UNKNOWN', 'LOCAL_FAILED', 'EXECUTOR_ERROR', 'FAILED'])

const MAX_SUMMARY = 140

function truncate(text, max = MAX_SUMMARY) {
  const s = String(text ?? '').trim()
  if (s.length <= max) return s
  return `${s.slice(0, max - 1)}…`
}

function stripHtmlAndWhitespace(text) {
  return String(text ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .split(/\r?\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .find(line => line !== '') ?? ''
}

function extract5xxStatus(text) {
  const m1 = STATUS_5XX_NAMED_RE.exec(text)
  if (m1) return m1[1]
  const m2 = STATUS_5XX_TITLE_RE.exec(text)
  if (m2) return m2[1]
  const m3 = STATUS_5XX_CODE_RE.exec(text)
  if (m3) return m3[1]
  return undefined
}

function isMeaningfulCode(code) {
  if (typeof code !== 'string') return false
  const c = code.trim()
  if (c === '') return false
  return !GENERIC_CODES.has(c.toUpperCase())
}

/**
 * Classify a task or hub error into a structured summary.
 *
 * @param {string | undefined} code
 * @param {string | undefined} message
 * @param {boolean} [retryable=false]
 * @returns {{ category: string, summary: string, retryable: boolean, hasRaw: boolean }}
 */
export function classifyError(code, message, retryable = false) {
  const codeStr = typeof code === 'string' ? code.trim() : ''
  const raw = typeof message === 'string' ? message : (message === undefined || message === null ? '' : String(message))
  const combined = `${codeStr} ${raw}`.trim()
  const rawTrimmed = raw.trim()
  const isHtml = HTML_RE.test(raw)

  const make = (category, summary, canRetry) => {
    const hasRaw = rawTrimmed.length > 0 && (
      isHtml
      || rawTrimmed.includes('\n')
      || rawTrimmed.length > MAX_SUMMARY
      || rawTrimmed !== summary
    )
    return { category, summary, retryable: Boolean(canRetry), hasRaw }
  }

  // 1. HTML / upstream gateway 5xx (checked before timeout so Cloudflare 524 stays upstream_5xx)
  if (isHtml || STATUS_5XX_CODE_RE.test(combined) || GATEWAY_TEXT_RE.test(combined)) {
    const status = extract5xxStatus(combined)
    const summary = status
      ? `模型网关 ${status}（上游临时异常），可重试`
      : '上游服务 5xx 临时异常，可重试'
    return make('upstream_5xx', summary, true)
  }

  // 2. Rate limit (429)
  if (RATE_LIMIT_RE.test(combined)) {
    return make('rate_limit', '触发限流（429），稍后可重试', true)
  }

  // 3. Auth (401 / 403 / unauthorized / invalid api key / oauth / token expired)
  if (AUTH_RE.test(combined)) {
    return make('auth', '鉴权失败（需检查令牌或登录状态）', false)
  }

  // 4. Timeout
  if (TIMEOUT_RE.test(combined)) {
    return make('timeout', '执行超时，可重试或调大时限', true)
  }

  // 5. Network
  if (NETWORK_RE.test(combined)) {
    return make('network', '网络连接失败，可重试', true)
  }

  // 6. Workspace
  if (WORKSPACE_RE.test(combined)) {
    return make('workspace', '工作区未配置或路径不存在', false)
  }

  // 7. Default: first clean non-empty line, truncated to 140 chars
  const line = stripHtmlAndWhitespace(raw)
  let summary
  if (line !== '') {
    const prepend = isMeaningfulCode(codeStr) && !line.toLowerCase().includes(codeStr.toLowerCase())
    summary = truncate(prepend ? `${codeStr}: ${line}` : line, MAX_SUMMARY)
  } else if (isMeaningfulCode(codeStr)) {
    summary = truncate(codeStr, MAX_SUMMARY)
  } else {
    summary = ''
  }

  const hasRaw = rawTrimmed.length > 0 && (
    rawTrimmed.includes('\n')
    || rawTrimmed.length > MAX_SUMMARY
    || rawTrimmed !== summary
  )
  return { category: 'unknown', summary, retryable: Boolean(retryable), hasRaw }
}

/**
 * Concise single-line error description for chat notices and logs.
 * Accepts an error object (`{ code, message, summary, retryable }`), Error, string, or nullish.
 *
 * @param {unknown} error
 * @param {string} [fallback='']
 * @returns {string}
 */
export function cleanErrorLine(error, fallback = '') {
  if (error !== null && error !== undefined) {
    if (typeof error === 'object') {
      const code = typeof error.code === 'string' ? error.code : undefined
      const msg = typeof error.message === 'string' && error.message.trim() !== '' ? error.message : undefined
      const retryable = error.retryable === true
      if (msg !== undefined) {
        const res = classifyError(code, msg, retryable)
        if (res.summary !== '') return res.summary
      }
      if (typeof error.summary === 'string' && error.summary.trim() !== '') {
        const res = classifyError(code, error.summary, retryable)
        if (res.summary !== '') return res.summary
      }
      if (code !== undefined && code.trim() !== '') {
        const res = classifyError(code, '', retryable)
        if (res.summary !== '') return res.summary
      }
    } else if (typeof error === 'string' && error.trim() !== '') {
      const res = classifyError(undefined, error, false)
      if (res.summary !== '') return res.summary
    }
  }
  if (typeof fallback === 'string' && fallback.trim() !== '') {
    return classifyError(undefined, fallback, false).summary
  }
  return ''
}
