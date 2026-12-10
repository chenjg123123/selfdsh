import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyError, cleanErrorLine } from '../error-format.js'

test('classifyError: Cloudflare 520 HTML and gateway 5xx', () => {
  const cf520 = `<!DOCTYPE html>
<html><head><title>api.example.com | 520: Web server is returning an unknown error</title></head>
<body><h1>Error 520</h1><p>Cloudflare ray id 12345</p></body></html>`
  const r = classifyError('API_ERROR', cf520, false)
  assert.equal(r.category, 'upstream_5xx')
  assert.equal(r.summary, '模型网关 520（上游临时异常），可重试')
  assert.equal(r.retryable, true)
  assert.equal(r.hasRaw, true)

  const gw504 = classifyError('HTTP', '504 Gateway Timeout from upstream')
  assert.equal(gw504.category, 'upstream_5xx')
  assert.equal(gw504.summary, '模型网关 504（上游临时异常），可重试')
  assert.equal(gw504.retryable, true)

  const genericHtml = classifyError('', '<!DOCTYPE html><html><body>Internal failure</body></html>')
  assert.equal(genericHtml.category, 'upstream_5xx')
  assert.equal(genericHtml.summary, '上游服务 5xx 临时异常，可重试')
  assert.equal(genericHtml.retryable, true)
  assert.equal(genericHtml.hasRaw, true)
})

test('classifyError: rate limit 429', () => {
  for (const msg of ['HTTP 429 Too Many Requests', 'rate limit exceeded for model', 'Too Many Requests']) {
    const r = classifyError('RATE', msg)
    assert.equal(r.category, 'rate_limit', msg)
    assert.equal(r.summary, '触发限流（429），稍后可重试')
    assert.equal(r.retryable, true)
  }
})

test('classifyError: auth failures (401, 403, invalid api key, oauth, token expired)', () => {
  for (const [code, msg] of [
    ['HTTP_401', '401 Unauthorized'],
    ['AUTH', 'Invalid API key provided'],
    ['OAUTH', 'oauth refresh failed'],
    ['ERR', 'token expired, please re-login'],
    ['HTTP_403', '403 access denied'],
  ]) {
    const r = classifyError(code, msg, true)
    assert.equal(r.category, 'auth', msg)
    assert.equal(r.summary, '鉴权失败（需检查令牌或登录状态）')
    assert.equal(r.retryable, false)
  }
})

test('classifyError: timeouts', () => {
  for (const [code, msg] of [
    ['EXEC_TIMEOUT', 'command killed after 60s'],
    ['ETIMEDOUT', 'socket timed out'],
    ['ERR', 'context deadline exceeded'],
  ]) {
    const r = classifyError(code, msg, false)
    assert.equal(r.category, 'timeout', `${code}: ${msg}`)
    assert.equal(r.summary, '执行超时，可重试或调大时限')
    assert.equal(r.retryable, true)
  }
})

test('classifyError: network errors', () => {
  for (const [code, msg] of [
    ['ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:7891'],
    ['hub-unreachable', 'could not reach hub'],
    ['NET', 'getaddrinfo ENOTFOUND hub.example'],
    ['NET', 'proxy tunnel failed'],
  ]) {
    const r = classifyError(code, msg, false)
    assert.equal(r.category, 'network', `${code}: ${msg}`)
    assert.equal(r.summary, '网络连接失败，可重试')
    assert.equal(r.retryable, true)
  }
})

test('classifyError: workspace missing', () => {
  for (const code of ['WORKSPACE_MISSING', 'WORKSPACE_NOT_SPECIFIED']) {
    const r = classifyError(code, 'no workspace configured', true)
    assert.equal(r.category, 'workspace')
    assert.equal(r.summary, '工作区未配置或路径不存在')
    assert.equal(r.retryable, false)
  }
})

test('classifyError: plain error, truncation, code prepending, and cleanErrorLine', () => {
  const plain = classifyError('LOCAL_FAILED', '编译失败', false)
  assert.equal(plain.category, 'unknown')
  assert.equal(plain.summary, '编译失败')
  assert.equal(plain.retryable, false)
  assert.equal(plain.hasRaw, false)

  const coded = classifyError('FILE_NOT_FOUND', 'missing foo.txt', false)
  assert.equal(coded.summary, 'FILE_NOT_FOUND: missing foo.txt')

  const redundant = classifyError('FILE_NOT_FOUND', 'FILE_NOT_FOUND: missing foo.txt', false)
  assert.equal(redundant.summary, 'FILE_NOT_FOUND: missing foo.txt')

  const long = classifyError('', 'x'.repeat(200), false)
  assert.equal(long.summary.length, 140)
  assert.ok(long.summary.endsWith('…'))
  assert.equal(long.hasRaw, true)

  assert.equal(
    cleanErrorLine({ code: 'API', message: '<!DOCTYPE html><title>522</title></html>' }),
    '模型网关 522（上游临时异常），可重试',
  )
  assert.equal(cleanErrorLine(undefined, 'fallback reason'), 'fallback reason')
  assert.equal(cleanErrorLine({ message: '磁盘满' }), '磁盘满')
})
