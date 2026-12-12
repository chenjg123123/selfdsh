/**
 * sync.js: local router tasks mirrored to the hub (stage, session, result), offline
 * catch-up, and hub events turned into 聊天对话 lines.
 */
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { HubError } from '../hub-client.js'
import { createSync, enrichRemoteInstruction, hubTaskId, isMine, isOffline, lineOf, noticeOf, resultLineOf, sessionEntriesOf, stageOf } from '../sync.js'
import { fakeLogger } from './helpers.mjs'

const offline = () => new HubError(503, 'hub-unreachable', 'hub unreachable')

function fakeClient() {
  const calls = []
  const c = {
    calls,
    down: false,
    refuse: new Set(),
    feed: { events: [], next: 0, latest: 0, reset: false },
    config: { controllerId: 'dsh-home' },
    guard(id) {
      if (c.down) throw offline()
      if (c.refuse.has(id)) throw new HubError(409, 'task-not-active', 'no', { fromHub: true })
    },
    async registerLocal(task) { c.guard(task.task_id); calls.push(['register', task.task_id, task.executor, task.dsh_profile, task.parent_task_id]); return { task_id: task.task_id } },
    async fallbackEvent(body) { c.guard(body.task_id); calls.push(body.renew ? ['renew', body.task_id] : ['event', body.task_id, body.stage, body.message]); return { ok: true } },
    async fallbackResult(body) { c.guard(body.task_id); calls.push(['result', body.task_id, body.status, body.summary, body.error?.code]); return { ok: true } },
    async cancel(id) { c.guard(id); calls.push(['cancel', id]); return {} },
    async appendSession(id, entries) { c.guard(id); calls.push(['session', id, entries.map(e => `${e.role}:${e.text}`)]); return { ok: true } },
    list: [],
    async listTasks() { if (c.down) throw offline(); calls.push(['list']); return c.list },
    async events({ after, wait, inbox, profile }) {
      if (c.down) throw offline()
      calls.push(['events', after, wait, inbox, profile])
      return c.feed
    },
    tasks: {},
    async getTask(id) {
      if (c.down) throw offline()
      calls.push(['get', id])
      if (c.tasks[id] === undefined) throw new HubError(404, 'task-not-found', 'no', { fromHub: true })
      return c.tasks[id]
    },
    async delivered(ids, profile) { if (c.down) throw offline(); calls.push(['delivered', ids, profile]); return { ok: true, marked: ids } },
    of(kind) { return calls.filter(x => x[0] === kind) },
  }
  return c
}

/** An event of a task this DSH (dsh-home, profile web) published. */
const mail = e => ({ created_by: 'dsh-home', reply_to: 'web', ...e })

function row(id, state, extra = {}) {
  return { id, partition: 'web', subject: `做 ${id}`, state, level: 'worker', progress: 0.3, todos: { ratio: '0/0' }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...extra }
}

async function setup(t, { rows = [], events = {}, notice = true, options = {} } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-sync-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const client = fakeClient()
  const board = { tasks: rows }
  const notices = []
  let clock = Date.parse('2026-11-24T10:00:00Z')
  const router = { snapshot: async () => board, ...(notice ? { notice: line => notices.push(line) } : {}) }
  const logger = fakeLogger()
  const make = () => createSync({
    client, logger, profile: 'web', stateFile: join(dir, 'sync-web.json'),
    router: () => router, sessions: () => ({ readSession: async id => ({ session: { id }, events: events[id] ?? [] }) }),
    now: () => clock, options,
  })
  return { client, board, notices, logger, dir, sync: make(), make, tick: ms => { clock += ms } }
}

test('hubTaskId is stable and always a valid hub id', () => {
  assert.equal(hubTaskId('web', 't-12'), 'local_web_t-12')
  assert.equal(hubTaskId('web', 'a/b c'), 'local_web_a-b-c')
  const long = hubTaskId('web', 'x'.repeat(200))
  assert.ok(long.length <= 96 && /^[A-Za-z0-9_.-]+$/.test(long))
  assert.equal(long, hubTaskId('web', 'x'.repeat(200)))
})

test('stage and line of router rows', () => {
  assert.equal(stageOf(row('a', 'queued')), 'received')
  assert.equal(stageOf(row('a', 'running')), 'step')
  assert.equal(stageOf(row('a', 'blocked')), 'blocked')
  assert.equal(stageOf(row('a', 'done')), undefined)
  assert.equal(lineOf(row('a', 'running', { todos: { ratio: '2/5', current: '写测试' } })), '2/5 写测试')
  assert.equal(lineOf(row('a', 'running', { todos: { done: 3, total: 7, current: '编写测试' } })), '[3/7] 编写测试')
  assert.equal(lineOf(row('a', 'running', { activity: { lastTool: 'bash' } })), '进行中', 'tool calls go to session log, not hub progress line')
  assert.equal(lineOf(row('a', 'queued', { activity: { lastTool: 'bash' } })), '排队中')
  assert.equal(lineOf(row('a', 'suspended', { suspendReason: '等待审批' })), '已挂起：等待审批')
  assert.equal(lineOf(row('a', 'suspended', { waitingOn: ['t1', 't2'] })), '已挂起：t1、t2')
  assert.equal(lineOf(row('a', 'blocked', { resumeNote: '需要密钥' })), '等你处理：需要密钥')
})

test('a DSH session log becomes hub session entries', () => {
  const entries = sessionEntriesOf([
    { type: 'user/message', seq: 1, time: 1, data: { message: { role: 'user', content: [{ type: 'text', text: '修登录' }] } } },
    { type: 'assistant/attempt', seq: 2, time: 2, data: {} },
    { type: 'assistant/message', seq: 3, time: 3, data: { message: { role: 'assistant', content: [{ type: 'text', text: '好' }] } } },
    { type: 'tool/call', seq: 4, time: 4, data: { name: 'bash', arguments: { cmd: 'ls' } } },
    { type: 'tool/result', seq: 5, time: 5, data: { output: [{ type: 'text', text: 'a.txt' }] } },
    { type: 'turn/end', seq: 6, time: 6, data: { reason: { kind: 'stop' } } },
    { type: 'todo/write', seq: 7, time: 7, data: { todos: [] } },
  ])
  assert.deepEqual(entries.map(e => [e.role, e.name, e.text]), [
    ['user', undefined, '修登录'], ['assistant', undefined, '好'], ['tool', 'bash', '调用 {"cmd":"ls"}'],
    ['tool', 'result', 'a.txt'], ['note', undefined, '回合结束：stop'],
  ])
})

test('sessionEntriesOf reads DSH 0.2.2 tool results (data.message) and skips compaction re-surfacing', () => {
  const entries = sessionEntriesOf([
    { type: 'tool/result', seq: 1, time: 1, surfaceOp: 'append', data: { message: { role: 'toolResult', toolCallId: 'c1', toolName: 'bash', content: [{ type: 'text', text: 'Error: invalid arguments' }], isError: true } } },
    { type: 'tool/result', seq: 2, time: 2, surfaceOp: 'replace', data: { message: { toolCallId: 'c0', toolName: 'bash', content: [{ type: 'text', text: 'old' }] } } },
  ])
  assert.deepEqual(entries.map(e => [e.role, e.name, e.text, e.error]), [['tool', 'bash', 'Error: invalid arguments', true]])
})

test('isOffline: network and 5xx wait; a hub refusal does not', () => {
  assert.equal(isOffline(offline()), true)
  assert.equal(isOffline(new HubError(409, 'x', 'y', { fromHub: true })), false)
  assert.equal(isOffline(new HubError(502, 'x', 'y', { fromHub: true })), true)
})

test('mirror: register once, a line per change, steps throttled, session and result at the end', async (t) => {
  const s = await setup(t, { rows: [row('t1', 'queued')], events: { s1: [{ type: 'user/message', seq: 1, time: 1, data: { message: { role: 'user', content: '修登录' } } }] } })
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('register'), [['register', 'local_web_t1', 'dsh-self/web/web', 'web', undefined]])
  assert.deepEqual(s.client.of('event'), [['event', 'local_web_t1', 'received', '排队中']])

  s.board.tasks = [row('t1', 'running', { sessionId: 's1', todos: { ratio: '1/3', current: '改表单' } })]
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('event').at(-1), ['event', 'local_web_t1', 'step', '1/3 改表单'])
  assert.deepEqual(s.client.of('session'), [['session', 'local_web_t1', ['user:修登录']]])

  s.board.tasks = [row('t1', 'running', { sessionId: 's1', todos: { ratio: '2/3', current: '跑测试' } })]
  s.tick(5_000)
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.calls.at(-1), ['renew', 'local_web_t1'], 'a step 5 s later only renews')
  s.tick(30_000)
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('event').at(-1), ['event', 'local_web_t1', 'step', '2/3 跑测试'])

  s.board.tasks = [row('t1', 'done', { sessionId: 's1', result: '登录修好了' })]
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('result'), [['result', 'local_web_t1', 'completed', '登录修好了', undefined]])
  assert.equal(s.client.of('register').length, 1)
  const before = s.client.calls.length
  await s.sync.mirrorOnce()
  assert.equal(s.client.calls.length, before, 'a finished task is left alone')
})

test('mirror: failed and cancelled rows end the same way on the hub; parents link', async (t) => {
  const s = await setup(t, { rows: [row('p', 'running', { level: 'manager' }), row('c1', 'failed', { parentId: 'p', error: '测试没过' }), row('c2', 'cancelled', { parentId: 'p' })] })
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('register').map(c => [c[1], c[4]]), [['local_web_p', undefined], ['local_web_c1', 'local_web_p'], ['local_web_c2', 'local_web_p']])
  assert.deepEqual(s.client.of('result'), [['result', 'local_web_c1', 'failed', '测试没过', 'LOCAL_FAILED']])
  assert.deepEqual(s.client.of('cancel'), [['cancel', 'local_web_c2']])
})

test('mirror: old finished rows are not backfilled; recent ones are', async (t) => {
  const old = new Date(Date.parse('2026-11-23T00:00:00Z')).toISOString()
  const s = await setup(t, { rows: [row('old', 'done', { updatedAt: old }), row('new', 'done', { updatedAt: '2026-11-24T09:00:00Z' })] })
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('register').map(c => c[1]), ['local_web_new'])
})

test('offline: nothing is lost; the latest state, the session and the result go out once the hub is back, also after a restart', async (t) => {
  const s = await setup(t, { rows: [row('t1', 'running', { sessionId: 's1' })], events: { s1: [] } })
  await s.sync.mirrorOnce()
  s.client.down = true
  s.board.tasks = [row('t1', 'blocked', { sessionId: 's1', resumeNote: '要 VPN' })]
  await s.sync.mirrorOnce()
  assert.ok(s.logger.lines.some(l => l.startsWith('warn agent-hub sync: hub not reachable')))
  // the task finishes while offline, and DSH restarts (a new sync reads the state file)
  s.board.tasks = [row('t1', 'done', { sessionId: 's1', result: '好了' })]
  const restarted = s.make()
  await assert.doesNotReject(restarted.mirrorOnce())
  assert.equal(s.client.of('result').length, 0)
  s.client.down = false
  await restarted.mirrorOnce()
  assert.equal(s.client.of('register').length, 1, 'not registered again after the restart')
  assert.deepEqual(s.client.of('result'), [['result', 'local_web_t1', 'completed', '好了', undefined]])
  assert.ok(s.logger.lines.some(l => l.startsWith('info agent-hub sync: hub reachable again')))
  const saved = JSON.parse(await readFile(join(s.dir, 'sync-web.json'), 'utf8'))
  assert.equal(saved.tasks.t1.finished, true)
})

test('offline session entries go out after reconnect, none twice', async (t) => {
  const events = { s1: [{ type: 'user/message', seq: 1, time: 1, data: { message: { role: 'user', content: 'a' } } }] }
  const s = await setup(t, { rows: [row('t1', 'running', { sessionId: 's1' })], events })
  await s.sync.mirrorOnce()
  s.client.down = true
  events.s1.push({ type: 'assistant/message', seq: 2, time: 2, data: { message: { role: 'assistant', content: 'b' } } })
  s.tick(31_000)
  await s.sync.mirrorOnce()
  s.client.down = false
  s.board.tasks = [row('t1', 'done', { sessionId: 's1', result: 'ok' })]
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('session').map(c => c[2]), [['user:a'], ['assistant:b']])
})

test('a row the hub refuses is dropped from the mirror; the others go on', async (t) => {
  const s = await setup(t, { rows: [row('bad', 'running'), row('good', 'running')] })
  s.client.refuse.add('local_web_bad')
  await s.sync.mirrorOnce()
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('register').map(c => c[1]), ['local_web_good'])
  assert.ok(s.logger.lines.some(l => l.includes('bad not mirrored')))
})

test('stream: starts at the head; only this DSH\'s mail becomes 聊天对话 lines, the end of a run in full', async (t) => {
  const s = await setup(t)
  s.client.feed = { events: [], next: 7, latest: 7, reset: false }
  await s.sync.streamOnce(0)
  assert.equal(s.sync.state.cursor, 7, 'no replay of old history')
  s.client.tasks.task_1 = {
    task_id: 'task_1', title: '查日志', agent: 'code-desk', status: 'completed', attempts: 1,
    result: { status: 'completed', summary: '找到了：\n超时出在网关', outputs: [{ name: 'log.md' }], agent: 'code-desk' },
  }
  s.client.feed = {
    next: 14, latest: 14, reset: false, events: [
      { seq: 8, kind: 'registered', task_id: 'local_ops_a', title: '备份', origin: { kind: 'local', by: 'dsh-office' }, created_by: 'dsh-office' },
      { seq: 9, kind: 'progress', stage: 'step', task_id: 'local_web_t1', title: '自己的', origin: { kind: 'local', by: 'dsh-home' } },
      mail({ seq: 10, kind: 'leased', task_id: 'task_1', title: '查日志', agent: 'code-desk' }),
      mail({ seq: 11, kind: 'progress', stage: 'step', message: '跑测试', task_id: 'task_1', title: '查日志', agent: 'code-desk' }),
      mail({ seq: 12, kind: 'completed', message: '找到了', task_id: 'task_1', title: '查日志', agent: 'code-desk', attempt: 1 }),
      { seq: 13, kind: 'completed', message: '云端发的', task_id: 'task_2', title: '别的', created_by: 'dsh-home', reply_to: 'cloud' },
      { seq: 14, kind: 'completed', message: '别人的', task_id: 'task_3', title: '别的', created_by: 'dsh-office' },
    ],
  }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, ['「查日志」（code-desk） 完成：找到了： / 超时出在网关；产出 log.md（全文：task_get task_1）'])
  assert.deepEqual(s.client.of('events').at(-1), ['events', 7, 0, 'mine', 'web'])
  assert.equal(s.sync.state.cursor, 14)
  // The same end again (a replay): not told twice. A new run (attempt 2) is.
  s.client.feed = { next: 15, latest: 15, reset: false, events: [mail({ seq: 15, kind: 'completed', task_id: 'task_1', title: '查日志', attempt: 1 })] }
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 1)
  s.client.tasks.task_1 = { ...s.client.tasks.task_1, attempts: 2, result: { status: 'completed', summary: '重做好了', agent: 'code-desk' } }
  s.client.feed = { next: 16, latest: 16, reset: false, events: [mail({ seq: 16, kind: 'completed', task_id: 'task_1', title: '查日志', attempt: 2 })] }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices.slice(1), ['「查日志」（code-desk） 完成：重做好了（第 2 次；全文：task_get task_1）'])
})

test('stream: watchAll (an observer) gets the whole hub again', async (t) => {
  const s = await setup(t, { options: { watchAll: true } })
  s.sync.state.cursor = 0
  s.client.feed = { next: 1, latest: 1, reset: false, events: [{ seq: 1, kind: 'created', task_id: 'task_3', title: '别人的', created_by: 'dsh-office' }] }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, ['云端新任务 「别人的」'])
  assert.deepEqual(s.client.of('events').at(-1), ['events', 0, 0, undefined, undefined])
})

test('isMine and resultLineOf', () => {
  assert.equal(isMine({ created_by: 'a' }, 'a', 'web'), true)
  assert.equal(isMine({ created_by: 'a', reply_to: 'ops' }, 'a', 'web'), false)
  assert.equal(isMine({ created_by: 'b', held_by: 'a', kind: 'cancelled' }, 'a', 'web'), true)
  assert.equal(isMine({ created_by: 'b', held_by: 'a', kind: 'progress' }, 'a', 'web'), false)
  assert.equal(resultLineOf({ task_id: 't', title: '问', agent: 'quick', status: 'failed', attempts: 1, result: { needs_input: '用 v1\n还是 v2？' } }),
    '「问」（quick） 需要回答：用 v1 / 还是 v2？（全文：task_get t）')
  assert.equal(resultLineOf({ task_id: 't', title: '编', status: 'failed', attempts: 3, result: { error: { message: '编译失败' } } }),
    '「编」 失败：编译失败（第 3 次；全文：task_get t）')
  assert.equal(resultLineOf({ task_id: 't', title: '文案', agent: 'w', status: 'completed', attempts: 1, result: { summary: '首页文案已更新。', outputs: [{ name: 'copy.md' }] } }),
    '「文案」（w） 完成：首页文案已更新；产出 copy.md（全文：task_get t）', 'no full stop right before the outputs')
  assert.equal(noticeOf({ kind: 'fallback_due', task_id: 't', title: '周报', agent: 'pool:report', message: 'no worker that can take it is online' }),
    '「周报」（pool:report） 没人接（能接的 worker 都不在线），需要你决定：自己做（fallback_take）、改派（task_dispatch 带 replaces）还是取消')
})

test('stream: the hub feed shape (origin as a kind string, created_by, dsh_profile) is filtered right', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 0
  s.client.feed = {
    next: 4, latest: 4, reset: false, events: [
      { seq: 1, kind: 'registered', task_id: 'local_web_t1', title: '自己的', origin: 'local', created_by: 'dsh-home', dsh_profile: 'web' },
      { seq: 2, kind: 'completed', task_id: 'local_web_t1', title: '自己的', message: '好了', origin: 'local', created_by: 'dsh-home', dsh_profile: 'web' },
      { seq: 3, kind: 'registered', task_id: 'local_ops_t1', title: '备份', origin: 'local', created_by: 'dsh-home', dsh_profile: 'ops' },
      { seq: 4, kind: 'completed', task_id: 'task_9', title: '写周报', agent: 'quick-mydesk', origin: 'controller', created_by: 'dsh-home',
        message: '周报写好了。\n--- report ---\nsummary: x\ntouched: none\nleft: none' },
      { seq: 5, kind: 'registered', task_id: 'local_ops_t2', title: '新的', origin: 'local', created_by: 'dsh-home', dsh_profile: 'ops', reply_to: 'ops' },
    ],
  }
  s.client.tasks.task_9 = { task_id: 'task_9', title: '写周报', agent: 'quick-mydesk', status: 'completed', attempts: 1,
    result: { status: 'completed', summary: '周报写好了。\n--- report ---\nsummary: x\ntouched: none\nleft: none', agent: 'quick-mydesk' } }
  await s.sync.streamOnce(0)
  // ops' old task (no reply_to: from before the mailbox) still shows; its new one goes to ops only.
  assert.deepEqual(s.notices, ['dsh-home（ops） 在本地开始 「备份」', '「写周报」（quick-mydesk） 完成：周报写好了。 / summary: x / touched: none / left: none（全文：task_get task_9）'])
})

test('stream: the same news for a task is told once, also after a restart; an old client\'s "working" is not news', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 0
  const step = (seq, m) => mail({ seq, kind: 'progress', stage: 'step', message: m, task_id: 'task_7', title: 'P7 收口', agent: 'quick-ws' })
  const keepAlive = seq => mail({ seq, kind: 'progress', message: 'working', task_id: 'task_8', title: '另一件', agent: 'quick-ws' })
  s.client.feed = { events: [step(1, '测试已 7/7 通过'), keepAlive(2)], next: 2, latest: 2, reset: false }
  await s.sync.streamOnce(0)
  for (let i = 0; i < 50; i++) {
    s.tick(31_000)
    s.client.feed = { events: [step(3 + 2 * i, '测试已 7/7 通过'), keepAlive(4 + 2 * i)], next: 4 + 2 * i, latest: 4 + 2 * i, reset: false }
    await s.sync.streamOnce(0)
  }
  assert.deepEqual(s.notices, ['「P7 收口」（quick-ws） 进度：测试已 7/7 通过'])
  // A new DSH process with the same state file still remembers what it said.
  const again = s.make()
  s.tick(31_000)
  s.client.feed = { events: [step(200, '测试已 7/7 通过')], next: 200, latest: 200, reset: false }
  await again.streamOnce(0)
  assert.equal(s.notices.length, 1)
  s.client.tasks.task_7 = { task_id: 'task_7', title: 'P7 收口', agent: 'quick-ws', status: 'completed', attempts: 1, result: { status: 'completed', summary: '好了', agent: 'quick-ws' } }
  s.client.feed = { events: [{ ...step(201, ''), kind: 'completed', message: '好了', attempt: 1 }], next: 201, latest: 201, reset: false }
  await again.streamOnce(0)
  assert.deepEqual(s.notices.slice(1), ['「P7 收口」（quick-ws） 完成：好了（全文：task_get task_7）'])
})

test('stream: step lines of one task at most every 30 s; a reset jumps to the head', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 1
  const step = (seq, m) => mail({ seq, kind: 'progress', stage: 'step', message: m, task_id: 'task_1', title: 'x' })
  s.client.feed = { events: [step(2, 'a'), step(3, 'b')], next: 3, latest: 3, reset: false }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, ['「x」 进度：a'])
  s.client.feed = { events: [], next: 3, latest: 900, reset: true }
  await s.sync.streamOnce(0)
  assert.equal(s.sync.state.cursor, 900)
})

test('stream without a router notice hook only logs', async (t) => {
  const s = await setup(t, { notice: false })
  s.sync.state.cursor = 0
  s.client.feed = { events: [mail({ seq: 1, kind: 'failed', message: 'boom', task_id: 't', title: 'y' })], next: 1, latest: 1, reset: false }
  await s.sync.streamOnce(0)
  // The task could not be read (gone): the event's own line goes out instead.
  assert.ok(s.logger.lines.includes('info agent-hub: 「y」 失败：boom'))
})

test('noticeOf skips plain step events without a message', () => {
  assert.equal(noticeOf({ kind: 'progress', stage: 'step', task_id: 't' }), undefined)
  assert.equal(noticeOf({ kind: 'progress', stage: 'blocked', message: '要密钥', title: 'z' }), '「z」 卡住了：要密钥')
})

test('noticeOf: a task handed back with a question reads as a question, not a failure', () => {
  assert.equal(noticeOf({ kind: 'failed', stage: 'needs_input', title: 'z', agent: 'quick', message: '用 v1 还是 v2？' }), '「z」（quick） 需要回答：用 v1 还是 v2？')
  assert.equal(noticeOf({ kind: 'failed', title: 'z', message: '编译失败' }), '「z」 失败：编译失败')
})

test('stall: a cloud task with no news for stallMinutes gets one 没有动静 line per silence', async (t) => {
  const s = await setup(t, { options: { stallMinutes: 20 } })
  const at = new Date(Date.parse('2026-11-24T10:00:00Z') - 5 * 60_000).toISOString()
  s.client.list = [
    { task_id: 'c1', title: '改接口', agent: 'quick', status: 'running', updated_at: at, origin: { kind: 'controller' }, created_by: 'dsh-home', reply_to: 'web' },
    { task_id: 'c2', title: '问过了', agent: 'quick', status: 'running', stage: 'needs_input', updated_at: at, origin: { kind: 'controller' }, created_by: 'dsh-home' },
    { task_id: 'c3', title: '云端发的', agent: 'quick', status: 'running', updated_at: at, origin: { kind: 'controller' }, created_by: 'dsh-home', reply_to: 'cloud' },
    { task_id: 'c4', title: '别人的', agent: 'quick', status: 'running', updated_at: at, origin: { kind: 'controller' }, created_by: 'dsh-office' },
    { task_id: 'l1', title: '本机的', status: 'running', updated_at: at, origin: { kind: 'local' } },
    { task_id: 'd1', title: '早做完', status: 'completed', updated_at: at, origin: { kind: 'controller' } },
  ]
  assert.deepEqual((await s.sync.stallOnce()).lines, [], 'five minutes is not a stall')
  s.tick(16 * 60_000)
  assert.deepEqual((await s.sync.stallOnce()).lines, ['「改接口」（quick） 没有动静：已经 21 分钟没有新进展'])
  assert.deepEqual(s.notices, ['「改接口」（quick） 没有动静：已经 21 分钟没有新进展'])
  s.tick(10 * 60_000)
  assert.deepEqual((await s.sync.stallOnce()).lines, [], 'said once per silence, also after a restart')
  assert.deepEqual((await s.make().stallOnce()).lines, [])
  // A session upload is news: the clock restarts from it.
  s.client.list = [{ ...s.client.list[0], session_updated_at: new Date(Date.parse('2026-11-24T10:00:00Z') + 25 * 60_000).toISOString() }]
  assert.deepEqual((await s.sync.stallOnce()).lines, [])
  s.tick(21 * 60_000)
  assert.equal((await s.sync.stallOnce()).lines.length, 1, 'quiet again: one more line')
  // Gone from the active list: forgotten.
  s.client.list = []
  await s.sync.stallOnce()
  assert.deepEqual(s.sync.state.stalled, {})
})

test('stall check is off with stallMinutes 0', async (t) => {
  const s = await setup(t, { options: { stallMinutes: 0 } })
  assert.deepEqual((await s.sync.stallOnce()).lines, [])
  assert.equal(s.client.of('list').length, 0)
})

test('mirror: a row the board lost while open is closed on the hub after 10 minutes, never on an empty board', async (t) => {
  const s = await setup(t, { rows: [row('a', 'running'), row('b', 'running')] })
  await s.sync.mirrorOnce()
  s.board.tasks = [row('b', 'running')]
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('cancel'), [], 'just gone: wait')
  s.tick(11 * 60_000)
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('cancel'), [['cancel', 'local_web_a']])
  assert.equal(s.sync.state.tasks.a, undefined, 'then forgotten')
  // An empty board says nothing: b stays.
  s.board.tasks = []
  s.tick(60 * 60_000)
  await s.sync.mirrorOnce()
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('cancel'), [['cancel', 'local_web_a']])
})

test('stream: a question handed back (waiting_input) asks for task_answer, each question once; shown results are marked delivered', async (t) => {
  const s = await setup(t)
  s.client.feed = { events: [], next: 1, latest: 1, reset: false }
  await s.sync.streamOnce(0)
  s.client.tasks.q1 = { task_id: 'q1', title: '建表', agent: 'pool:code', status: 'waiting_input', attempts: 0, result: { status: 'partial', needs_input: 'Postgres 还是 SQLite？', agent: 'quick' } }
  s.client.feed = { next: 2, latest: 2, reset: false, events: [mail({ seq: 2, kind: 'waiting_input', stage: 'needs_input', task_id: 'q1', title: '建表', message: 'Postgres 还是 SQLite？', attempt: 0 })] }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, ['「建表」（quick） 需要回答：Postgres 还是 SQLite？（回答：task_answer q1；全文：task_get q1）'])
  assert.deepEqual(s.client.of('delivered'), [['delivered', ['q1'], 'web']])
  // Answered, back to the worker, and it asks again (same attempt count): a new question, told again.
  s.client.tasks.q1 = { ...s.client.tasks.q1, result: { status: 'partial', needs_input: '表名用什么？', agent: 'quick' } }
  s.client.feed = { next: 4, latest: 4, reset: false, events: [
    mail({ seq: 3, kind: 'answered', task_id: 'q1', title: '建表', message: 'SQLite' }),
    mail({ seq: 4, kind: 'waiting_input', stage: 'needs_input', task_id: 'q1', title: '建表', message: '表名用什么？', attempt: 0 }),
  ] }
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 2)
  assert.match(s.notices[1], /表名用什么？（回答：task_answer q1/)
})

test('stream: overdue asks the user to decide; a reassigned one just says so; an older hub without delivered is fine', async (t) => {
  const s = await setup(t)
  s.client.delivered = async () => { throw new HubError(404, 'not-found', 'no route', { fromHub: true }) }
  s.client.feed = { events: [], next: 1, latest: 1, reset: false }
  await s.sync.streamOnce(0)
  s.client.feed = { next: 3, latest: 3, reset: false, events: [
    mail({ seq: 2, kind: 'overdue', task_id: 'o1', title: '部署', message: '95 min since it was published, due after 90 min; running' }),
    mail({ seq: 3, kind: 'overdue', task_id: 'o2', title: '抓取', agent: 'quick', message: '40 min since it was published, due after 30 min; taken from quick for another worker' }),
  ] }
  await s.sync.streamOnce(0)
  assert.match(s.notices[0], /^「部署」 超时（已 95 分钟，期限 90 分钟），需要你决定：继续等、改派/)
  assert.match(s.notices[1], /^「抓取」（quick） 超时（已 40 分钟，期限 30 分钟），已从原来的 worker 收回改派给别人/)
  assert.deepEqual(s.logger.lines.filter(l => l.startsWith('warn')), [])
})

test('stream: a decision line is not hidden by later news in the same read; an answer settles a question', async (t) => {
  const s = await setup(t)
  s.client.feed = { events: [], next: 1, latest: 1, reset: false }
  await s.sync.streamOnce(0)
  s.client.feed = { next: 7, latest: 7, reset: false, events: [
    // overdue (decide), then an ordinary progress line in the same read: both reach the 聊天对话, the decision first
    mail({ seq: 2, kind: 'overdue', task_id: 'o1', title: '部署', message: '95 min since it was published, due after 90 min; running' }),
    mail({ seq: 3, kind: 'progress', stage: 'started', task_id: 'o1', title: '部署', message: '还在跑' }),
    // reassigned on overdue: the requeue says why
    mail({ seq: 4, kind: 'overdue', task_id: 'o2', title: '抓取', message: '40 min since it was published, due after 30 min; taken from quick for another worker' }),
    mail({ seq: 5, kind: 'requeued', task_id: 'o2', title: '抓取', message: 'overdue: reassigned from quick' }),
    // asked while working, answered in the same read: nothing waits on the user any more
    mail({ seq: 6, kind: 'progress', stage: 'needs_input', task_id: 'q1', title: '迁移', message: '旧表要不要保留？' }),
    mail({ seq: 7, kind: 'answered', task_id: 'q1', title: '迁移', message: '保留' }),
  ] }
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 4)
  assert.match(s.notices[0], /^「部署」 超时（已 95 分钟.*需要你决定/)
  assert.match(s.notices[1], /^「部署」 开始做了：还在跑/)
  assert.match(s.notices[2], /^「抓取」 超时，已从原来的 worker 收回，重新排队/)
  assert.equal(s.notices[3], '「迁移」 已把回答交回 worker')
  assert.deepEqual(s.client.of('delivered'), [['delivered', ['o1'], 'web']])
})

// --- many tasks: nothing gets lost on the way to the 聊天对话 -----------------------------

test('stream: a gap in the hub\'s stream no longer swallows results; the events it still keeps are read', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 10
  s.client.feed = { events: [], next: 10, latest: 10, reset: false }
  await s.sync.streamOnce(0) // a good read: the catch-up looks from here on
  s.tick(3 * 3600_000) // this DSH was away; meanwhile thousands of events pushed the old ones out
  const finished = new Date(Date.parse('2026-11-24T10:00:00Z') + 3600_000).toISOString()
  const rows = {
    completed: [
      { task_id: 'task_gap', status: 'completed', attempts: 1, created_by: 'dsh-home', reply_to: 'web', finished_at: finished, title: '修日志' },
      { task_id: 'task_old', status: 'completed', attempts: 1, created_by: 'dsh-home', reply_to: 'web', finished_at: '2026-11-20T00:00:00Z', title: '很早的' },
      { task_id: 'task_other', status: 'completed', attempts: 1, created_by: 'dsh-office', finished_at: finished, title: '别人的' },
      { task_id: 'local_web_t1', status: 'completed', attempts: 1, created_by: 'dsh-home', reply_to: 'web', origin: 'local', finished_at: finished },
    ],
    waiting_input: [{ task_id: 'task_ask', status: 'waiting_input', attempts: 1, created_by: 'dsh-home', reply_to: 'web', updated_at: finished, title: '选库' }],
  }
  s.client.listTasks = async ({ status } = {}) => { s.client.calls.push(['list', status]); return rows[status] ?? [] }
  s.client.tasks = {
    task_gap: { task_id: 'task_gap', title: '修日志', status: 'completed', attempts: 1, agent: 'w1', result: { summary: '改好了' } },
    task_ask: { task_id: 'task_ask', title: '选库', status: 'waiting_input', attempts: 1, agent: 'w1', result: { needs_input: '用 A 还是 B？' } },
    task_kept: { task_id: 'task_kept', title: '还在', status: 'completed', attempts: 1, agent: 'w1', result: { summary: '也好了' } },
  }
  // The hub says reset, and hands over what it still keeps (events after its oldest).
  s.client.feed = { reset: true, next: 9001, latest: 9001, events: [
    mail({ seq: 9000, kind: 'completed', task_id: 'task_gap', title: '修日志', attempt: 1 }),
    mail({ seq: 9001, kind: 'completed', task_id: 'task_kept', title: '还在', attempt: 1 }),
  ] }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, [
    '「修日志」（w1） 完成：改好了（全文：task_get task_gap）',
    '「选库」（w1） 需要回答：用 A 还是 B？（回答：task_answer task_ask；全文：task_get task_ask）',
    '「还在」（w1） 完成：也好了（全文：task_get task_kept）',
  ], 'the gap\'s result once (not again from the kept event), the kept events too, nothing of others or of old')
  assert.equal(s.sync.state.cursor, 9001)
  assert.ok(s.logger.lines.some(l => l.includes('event stream')))
  assert.deepEqual(s.client.of('delivered').map(c => c[1]), [['task_gap', 'task_ask', 'task_kept']])
})

test('stream: a hub whose stream started over: results since the last read are looked up, then on from its end', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 5000
  s.client.feed = { events: [], next: 5000, latest: 5000, reset: false }
  await s.sync.streamOnce(0)
  const finished = new Date(Date.parse('2026-11-24T10:00:00Z') + 60_000).toISOString()
  s.tick(120_000)
  s.client.listTasks = async ({ status } = {}) => (status === 'failed' ? [{ task_id: 'task_f', status: 'failed', attempts: 2, created_by: 'dsh-home', reply_to: 'web', finished_at: finished }] : [])
  s.client.tasks.task_f = { task_id: 'task_f', title: '部署', status: 'failed', attempts: 2, agent: 'w1', result: { error: { message: '磁盘满' } } }
  s.client.feed = { reset: true, events: [], next: 12, latest: 12 }
  await s.sync.streamOnce(0)
  assert.deepEqual(s.notices, ['「部署」（w1） 失败：磁盘满（第 2 次；全文：task_get task_f）'])
  assert.equal(s.sync.state.cursor, 12)
  s.client.feed = { reset: true, events: [], next: 12, latest: 12 }
  s.sync.state.cursor = 99
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 1, 'told once')
})

test('stream: after a long gap at most 20 end lines one by one, the rest counted', async (t) => {
  const s = await setup(t)
  s.sync.state.cursor = 3
  s.client.feed = { events: [], next: 3, latest: 3, reset: false }
  await s.sync.streamOnce(0)
  const at = new Date(Date.parse('2026-11-24T10:00:00Z') + 1000).toISOString()
  const many = Array.from({ length: 25 }, (_, i) => ({ task_id: `task_${i}`, status: 'completed', attempts: 1, created_by: 'dsh-home', reply_to: 'web', finished_at: at }))
  for (const r of many) s.client.tasks[r.task_id] = { ...r, title: r.task_id, agent: 'w1', result: { summary: 'ok' } }
  s.client.listTasks = async ({ status } = {}) => (status === 'completed' ? many : [])
  s.client.feed = { reset: true, events: [], next: 1, latest: 1 }
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 21)
  assert.equal(s.notices.at(-1), '另有 5 个任务在这段时间结束了（task_list 可以看全部）')
})

test('mirror: a busy hub (429) is waited out, the row is not dropped', async (t) => {
  const s = await setup(t, { rows: [row('a', 'running'), row('b', 'running')] })
  let busy = true
  const register = s.client.registerLocal
  s.client.registerLocal = async (task) => {
    if (busy) throw new HubError(429, 'too-many-requests', 'slow down', { fromHub: true })
    return register(task)
  }
  await s.sync.mirrorOnce()
  assert.equal(s.sync.state.tasks.a?.gone, undefined)
  busy = false
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('register').map(c => c[1]), ['local_web_a', 'local_web_b'])
})

test('stall: open tasks are listed per state, so older ones are checked too', async (t) => {
  const s = await setup(t)
  const asked = []
  s.client.listTasks = async ({ status, limit } = {}) => { asked.push([status, limit]); return [] }
  await s.sync.stallOnce()
  assert.deepEqual(asked, [['running', 200], ['accepted', 200]])
})

test('P0: empty board closes orphaned hub tasks when router is ready or snap.partitions is present', async (t) => {
  const s = await setup(t, { rows: [row('a', 'running')] })
  s.board.partitions = ['web']
  await s.sync.mirrorOnce()
  s.board.tasks = []
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('cancel'), [], 'first miss starts timer')
  s.tick(11 * 60_000)
  await s.sync.mirrorOnce()
  assert.deepEqual(s.client.of('cancel'), [['cancel', 'local_web_a']])
  assert.equal(s.sync.state.tasks.a, undefined)
})

test('P0 reapOnce: own-profile orphan reconciliation (even with wiped state) + leader 24h offline cleanup + 403 skip', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-reap-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const client = fakeClient()
  const cancelCalls = []
  const cancelledSet = new Set()
  client.cancel = async (id, reason) => {
    cancelCalls.push([id, reason])
    if (id === 'local_other_refused') throw new HubError(403, 'not-creator', 'not yours', { fromHub: true })
    cancelledSet.add(id)
    return {}
  }
  let clock = Date.parse('2026-11-26T10:00:00Z')
  const staleAt = new Date(clock - 30 * 3600_000).toISOString()
  const freshAt = new Date(clock - 2 * 3600_000).toISOString()
  client.listTasks = async ({ status } = {}) => {
    if (status === 'running') {
      return [
        { task_id: 'local_web_ghost', status: 'running', origin: { kind: 'local' }, dsh_profile: 'web', updated_at: freshAt },
        { task_id: 'local_web_alive', status: 'running', origin: { kind: 'local' }, dsh_profile: 'web', updated_at: freshAt },
        { task_id: 'local_other_stale', status: 'running', origin: { kind: 'local' }, dsh_profile: 'desktop', quiet: true, updated_at: staleAt },
        { task_id: 'local_other_refused', status: 'running', origin: { kind: 'local' }, dsh_profile: 'desktop', quiet: true, updated_at: staleAt },
        { task_id: 'local_other_fresh', status: 'running', origin: { kind: 'local' }, dsh_profile: 'desktop', quiet: true, updated_at: freshAt },
      ].filter(t => !cancelledSet.has(t.task_id))
    }
    return []
  }
  const board = { tasks: [row('alive', 'running')], partitions: ['web'] }
  const sync = createSync({
    client,
    logger: fakeLogger(),
    profile: 'web',
    stateFile: join(dir, 'sync-web.json'),
    router: () => ({ snapshot: async () => board }),
    getRole: () => ({ role: 'leader', leaderId: 'dsh-home' }),
    now: () => clock,
    options: { reapOfflineHours: 24 },
  })

  // First pass: ghost starts orphan timer; stale offline is reaped immediately; refused is remembered.
  const r1 = await sync.reapOnce()
  assert.deepEqual(r1.reaped, ['local_other_stale'])
  assert.ok(sync.state.hubOrphans.local_web_ghost !== undefined)
  assert.ok(sync.state.reapRefused.local_other_refused !== undefined)

  // Second pass after 11 min: ghost is cancelled; refused is NOT retried!
  clock += 11 * 60_000
  const callsBefore = cancelCalls.length
  const r2 = await sync.reapOnce()
  assert.deepEqual(r2.reaped, ['local_web_ghost'])
  const newCalls = cancelCalls.slice(callsBefore)
  assert.deepEqual(newCalls.map(c => c[0]), ['local_web_ghost'])
})

test('P1 exchange bridge: claimExchangeOnce -> dispatchRemote -> progress/result to outbox without duplicate registerLocal, plus ABORTED.json', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-ex-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const exDir = join(dir, 'exchange')
  await mkdir(join(exDir, 'inbox', 'task_cloud_1'), { recursive: true })
  await mkdir(join(exDir, 'inbox', 'task_worker_only'), { recursive: true })
  await writeFile(join(exDir, 'inbox', 'task_cloud_1', 'task.json'), JSON.stringify({
    task_id: 'task_cloud_1',
    agent: 'dsh-mydesk',
    title: '远程查日志',
    instruction: '检查本地日志',
    workspace: 'dsh-warroom',
    priority: 'high',
    context: { partition: 'warroom' },
  }))
  await writeFile(join(exDir, 'inbox', 'task_worker_only', 'task.json'), JSON.stringify({
    task_id: 'task_worker_only',
    agent: 'quick-mydesk',
    title: '给 worker 的',
    instruction: '不要接',
  }))

  const client = fakeClient()
  const dispatched = []
  const cancelled = []
  const board = { tasks: [], partitions: ['warroom'] }
  const router = {
    snapshot: async () => board,
    dispatchRemote: async (spec) => {
      dispatched.push(spec)
      board.tasks.push(row('r1', 'running', { hubTaskId: spec.hubTaskId, todos: { done: 1, total: 2, current: '读日志' }, sessionId: 'sess1' }))
      return { id: 'r1' }
    },
    cancelTask: async (rowId, reason) => { cancelled.push([rowId, reason]) },
  }
  const sync = createSync({
    client,
    logger: fakeLogger(),
    profile: 'desktop',
    stateFile: join(dir, 'sync-desktop.json'),
    router: () => router,
    sessions: () => ({
      readSession: async () => ({
        events: [{ type: 'assistant/message', seq: 1, time: 1000, data: { message: { role: 'assistant', content: '正在分析' } } }],
      }),
    }),
    now: () => Date.parse('2026-11-26T10:00:00Z'),
    options: { exchangeDir: exDir },
  })

  // mirrorOnce claims eligible task_cloud_1 (ignoring task_worker_only), writes progress & session, NEVER calls registerLocal!
  await sync.mirrorOnce()
  assert.equal(dispatched.length, 1)
  assert.equal(dispatched[0].hubTaskId, 'task_cloud_1')
  assert.equal(client.of('register').length, 0, 'remote-claimed task must NOT register duplicate local_* mirror')
  const claim = JSON.parse(await readFile(join(exDir, 'working', 'task_cloud_1', 'claim.json'), 'utf8'))
  assert.equal(claim.by, 'dsh-router')
  const prog = await readFile(join(exDir, 'working', 'task_cloud_1', 'progress.jsonl'), 'utf8')
  assert.match(prog, /\[1\/2\] 读日志/)
  const sess = await readFile(join(exDir, 'working', 'task_cloud_1', 'session.jsonl'), 'utf8')
  assert.match(sess, /正在分析/)

  // Complete the task -> writes outbox/task_cloud_1/result.json atomically
  board.tasks = [row('r1', 'done', { hubTaskId: 'task_cloud_1', result: '查完了，没异常', sessionId: 'sess1' })]
  await sync.mirrorOnce()
  assert.equal(client.of('register').length, 0)
  const resDoc = JSON.parse(await readFile(join(exDir, 'outbox', 'task_cloud_1', 'result.json'), 'utf8'))
  assert.equal(resDoc.task_id, 'task_cloud_1')
  assert.equal(resDoc.status, 'completed')
  assert.equal(resDoc.summary, '查完了，没异常')
  assert.deepEqual(resDoc.outputs, [])
  assert.ok(resDoc.completed_at)

  // Test ABORTED.json propagation on a second claimed task
  await mkdir(join(exDir, 'inbox', 'task_abort_2'), { recursive: true })
  await writeFile(join(exDir, 'inbox', 'task_abort_2', 'task.json'), JSON.stringify({
    task_id: 'task_abort_2',
    agent: 'worker-x',
    title: '可取消',
    instruction: 'run',
    context: { delegate_to_dsh: true },
  }))
  board.tasks = []
  router.dispatchRemote = async (spec) => ({ id: 'r2' })
  await sync.claimExchangeOnce()
  await writeFile(join(exDir, 'working', 'task_abort_2', 'ABORTED.json'), '{"reason":"cancelled"}')
  const ab = await sync.claimExchangeOnce()
  assert.equal(ab.aborted, 1)
  assert.deepEqual(cancelled, [['r2', '云端已取消']])
})

test('P2 leader stream: receives remote completions/failures/questions without noisy progress spam, and pushes role to router', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-leader-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const client = fakeClient()
  const notices = []
  const roleUpdates = []
  const router = {
    snapshot: async () => ({ tasks: [] }),
    notice: line => notices.push(line),
    setCoordinationRole: info => roleUpdates.push(info),
  }
  const sync = createSync({
    client,
    logger: fakeLogger(),
    profile: 'cloud',
    stateFile: join(dir, 'sync-cloud.json'),
    router: () => router,
    getRole: () => ({ role: 'leader', leaderId: 'dsh-home', takenOver: false }),
    now: () => Date.parse('2026-11-26T10:00:00Z'),
  })
  sync.notifyRoleChange()
  assert.equal(roleUpdates.length, 1)
  assert.equal(roleUpdates[0].role, 'leader')

  sync.state.cursor = 0
  client.tasks.local_desktop_t1 = {
    task_id: 'local_desktop_t1',
    title: '桌面构建',
    agent: 'dsh-self',
    status: 'completed',
    attempts: 1,
    result: { status: 'completed', summary: '构建通过' },
  }
  client.feed = {
    next: 5,
    latest: 5,
    reset: false,
    events: [
      { seq: 1, kind: 'registered', task_id: 'local_desktop_t1', title: '桌面构建', origin: 'local', created_by: 'dsh-local', dsh_profile: 'desktop' },
      { seq: 2, kind: 'progress', stage: 'step', message: '编译中', task_id: 'local_desktop_t1', title: '桌面构建', origin: 'local', created_by: 'dsh-local', dsh_profile: 'desktop' },
      { seq: 3, kind: 'completed', task_id: 'local_desktop_t1', title: '桌面构建', origin: 'local', created_by: 'dsh-local', dsh_profile: 'desktop', attempt: 1 },
      { seq: 4, kind: 'completed', task_id: 'local_cloud_own', title: '自己的镜像', origin: 'local', created_by: 'dsh-home', dsh_profile: 'cloud', attempt: 1 },
    ],
  }
  await sync.streamOnce(0)
  // Leader polls whole hub (no inbox=mine filter)
  assert.deepEqual(client.of('events').at(-1), ['events', 0, 0, undefined, undefined])
  // Only remote completion arrived; own mirror & remote registered/progress were filtered out
  assert.deepEqual(notices, ['「桌面构建」 完成：构建通过（全文：task_get local_desktop_t1）'])
})

test('P3: resultLineOf cleans Cloudflare HTML errors; streamOnce aggregates >=3 plain progress lines while keeping finals immediate', async (t) => {
  const cfLine = resultLineOf({
    task_id: 't_cf',
    title: '生成报告',
    agent: 'claude',
    status: 'failed',
    attempts: 1,
    result: { error: { code: 'API', message: '<!DOCTYPE html><title>520: Web server is returning an unknown error</title></html>' } },
  })
  assert.equal(cfLine, '「生成报告」（claude） 失败：模型网关 520（上游临时异常），可重试（全文：task_get t_cf）')

  const s = await setup(t)
  s.sync.state.cursor = 0
  s.client.tasks.t_done = { task_id: 't_done', title: '完成项', agent: 'w1', status: 'completed', attempts: 1, result: { summary: '全部就绪' } }
  s.client.feed = {
    next: 4,
    latest: 4,
    reset: false,
    events: [
      mail({ seq: 1, kind: 'progress', stage: 'step', message: '[1/3] 步一', task_id: 'p1', title: '任务一', agent: 'w1' }),
      mail({ seq: 2, kind: 'progress', stage: 'step', message: '[2/3] 步二', task_id: 'p2', title: '任务二', agent: 'w1' }),
      mail({ seq: 3, kind: 'progress', stage: 'step', message: '[1/2] 步三', task_id: 'p3', title: '任务三', agent: 'w1' }),
      mail({ seq: 4, kind: 'completed', task_id: 't_done', title: '完成项', agent: 'w1', attempt: 1 }),
    ],
  }
  await s.sync.streamOnce(0)
  assert.equal(s.notices.length, 2)
  assert.equal(s.notices[0], '「完成项」（w1） 完成：全部就绪（全文：task_get t_done）')
  assert.match(s.notices[1], /^进展汇总（3 项）：/)
  assert.ok(s.notices[1].includes('任务一') && s.notices[1].includes('任务二') && s.notices[1].includes('任务三'))
})

test('exchange bridge: .dsh-bridge.lock is created, refreshed on each claimExchangeOnce, and removed on stop()', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-lock-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const exDir = join(dir, 'exchange')
  const lockPath = join(exDir, '.dsh-bridge.lock')
  let clock = Date.parse('2026-12-12T04:00:00Z')
  let hasDispatch = false
  const router = {
    snapshot: async () => ({ tasks: [] }),
  }
  const sync = createSync({
    client: fakeClient(),
    logger: fakeLogger(),
    profile: 'desktop',
    stateFile: join(dir, 'sync-desktop.json'),
    router: () => (hasDispatch ? { ...router, dispatchRemote: async () => ({ id: 'r1' }) } : router),
    now: () => clock,
    options: { exchangeDir: exDir, mirror: false, notices: false, reapCheckMs: 0, exchangeIntervalMs: 60_000 },
  })

  // Without dispatchRemote, lock is not written
  await sync.claimExchangeOnce()
  await assert.rejects(access(lockPath), { code: 'ENOENT' })

  // With dispatchRemote, lock is created atomically
  hasDispatch = true
  await sync.claimExchangeOnce()
  const lock1 = JSON.parse(await readFile(lockPath, 'utf8'))
  assert.equal(lock1.pid, process.pid)
  assert.equal(lock1.profile, 'desktop')
  assert.equal(lock1.updated_at, '2026-12-12T04:00:00.000Z')
  assert.equal(lock1.by, 'dsh-router')

  // Subsequent call refreshes updated_at
  clock += 5_000
  await sync.claimExchangeOnce()
  const lock2 = JSON.parse(await readFile(lockPath, 'utf8'))
  assert.equal(lock2.updated_at, '2026-12-12T04:00:05.000Z')

  // stop() removes lock and ignores ENOENT on repeated calls
  const stop = sync.start()
  stop()
  await assert.rejects(access(lockPath), { code: 'ENOENT' })
  assert.doesNotThrow(() => stop())
})

test('exchange bridge: enrichRemoteInstruction forwards workspace_path, ref, and non-internal input attachment paths', async (t) => {
  // Pure helper behavior: unchanged when no extra context or input files
  assert.equal(enrichRemoteInstruction({ instruction: '只做分析' }, '/tmp/w', ['task.json', 'claim.json', '.hidden', 'a.tmp']), '只做分析')

  const dir = await mkdtemp(join(tmpdir(), 'dsh-inputs-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const exDir = join(dir, 'exchange')
  const taskDir = join(exDir, 'inbox', 'task_attach_1')
  await mkdir(taskDir, { recursive: true })
  await writeFile(join(taskDir, 'task.json'), JSON.stringify({
    task_id: 'task_attach_1',
    agent: 'dsh-mydesk',
    title: '执行脚本并打补丁',
    instruction: '请应用补丁并执行推送脚本',
    workspace: 'dsh-warroom',
    workspace_path: 'E:\\PythonProject\\dsh-warroom',
    ref: 'feat/bridge-fix',
  }))
  await writeFile(join(taskDir, 'push.ps1'), 'Write-Host "ok"\n')
  await writeFile(join(taskDir, 'changes.patch'), 'diff --git a/a b/a\n')
  await writeFile(join(taskDir, '.executor-start.json'), '{}')
  await writeFile(join(taskDir, '.dotfile'), 'ignored')
  await writeFile(join(taskDir, 'draft.tmp'), 'ignored')
  await writeFile(join(taskDir, 'progress.jsonl'), '')
  await writeFile(join(taskDir, 'session.jsonl'), '')

  const dispatched = []
  const router = {
    snapshot: async () => ({ tasks: [] }),
    dispatchRemote: async (spec) => {
      dispatched.push(spec)
      return { id: 'row_attach_1' }
    },
  }
  const sync = createSync({
    client: fakeClient(),
    logger: fakeLogger(),
    profile: 'desktop',
    stateFile: join(dir, 'sync-desktop.json'),
    router: () => router,
    now: () => Date.parse('2026-12-12T04:10:00Z'),
    options: { exchangeDir: exDir },
  })

  const res = await sync.claimExchangeOnce()
  assert.equal(res.claimed, 1)
  assert.equal(dispatched.length, 1)
  const workDir = join(exDir, 'working', 'task_attach_1')
  const inst = dispatched[0].instruction
  assert.ok(inst.startsWith('请应用补丁并执行推送脚本\n\n'))
  assert.ok(inst.includes('E:\\PythonProject\\dsh-warroom'))
  assert.ok(inst.includes('feat/bridge-fix'))
  assert.ok(inst.includes(`- changes.patch: ${join(workDir, 'changes.patch')}`))
  assert.ok(inst.includes(`- push.ps1: ${join(workDir, 'push.ps1')}`))
  for (const excluded of ['task.json', 'claim.json', '.executor-start.json', '.dotfile', 'draft.tmp', 'progress.jsonl', 'session.jsonl']) {
    assert.ok(!inst.includes(excluded), `internal/temp file ${excluded} must not appear in instruction`)
  }
})

test('exchange bridge: dispatchRemote error writes failed/<taskId>/result.json and does not block subsequent tasks', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-dispatch-err-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const exDir = join(dir, 'exchange')
  await mkdir(join(exDir, 'inbox', 'task_1_fail'), { recursive: true })
  await mkdir(join(exDir, 'inbox', 'task_2_ok'), { recursive: true })
  await writeFile(join(exDir, 'inbox', 'task_1_fail', 'task.json'), JSON.stringify({
    task_id: 'task_1_fail',
    agent: 'dsh-mydesk',
    title: '坏分区任务',
    instruction: '跑一下',
    workspace: 'disabled-part',
  }))
  await writeFile(join(exDir, 'inbox', 'task_2_ok', 'task.json'), JSON.stringify({
    task_id: 'task_2_ok',
    agent: 'dsh-mydesk',
    title: '好分区任务',
    instruction: '正常执行',
    workspace: 'warroom',
  }))

  const logger = fakeLogger()
  const dispatched = []
  const router = {
    snapshot: async () => ({ tasks: [] }),
    dispatchRemote: async (spec) => {
      if (spec.hubTaskId === 'task_1_fail') {
        throw new Error('partition "disabled-part" is disabled')
      }
      dispatched.push(spec)
      return { id: 'row_ok_2' }
    },
  }
  const sync = createSync({
    client: fakeClient(),
    logger,
    profile: 'desktop',
    stateFile: join(dir, 'sync-desktop.json'),
    router: () => router,
    now: () => Date.parse('2026-12-12T04:20:00Z'),
    options: { exchangeDir: exDir },
  })

  const res = await sync.claimExchangeOnce()
  assert.equal(res.claimed, 1)
  assert.equal(res.failed, 1)
  assert.deepEqual(dispatched.map(d => d.hubTaskId), ['task_2_ok'])
  assert.equal(Object.values(sync.state.remote).some(r => r.hubTaskId === 'task_1_fail'), false)
  assert.equal(sync.state.remote.row_ok_2?.hubTaskId, 'task_2_ok')

  const failedDoc = JSON.parse(await readFile(join(exDir, 'failed', 'task_1_fail', 'result.json'), 'utf8'))
  assert.equal(failedDoc.task_id, 'task_1_fail')
  assert.equal(failedDoc.status, 'failed')
  assert.equal(failedDoc.summary, 'partition "disabled-part" is disabled')
  assert.equal(failedDoc.error.code, 'DISPATCH_FAILED')
  assert.equal(failedDoc.error.message, 'partition "disabled-part" is disabled')
  assert.equal(failedDoc.error.summary, 'partition "disabled-part" is disabled')
  assert.equal(failedDoc.error.retryable, false)
  assert.equal(failedDoc.completed_at, '2026-12-12T04:20:00.000Z')
  assert.ok(logger.lines.some(l => l.startsWith('warn ') && l.includes('task_1_fail')))
})

test('exchange bridge: exchangeIntervalMs polls quickly with claimBusy mutex and stop() cleans timer & lock', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-ex-poll-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const exDir = join(dir, 'exchange')
  await mkdir(join(exDir, 'inbox', 'task_fast_1'), { recursive: true })
  await writeFile(join(exDir, 'inbox', 'task_fast_1', 'task.json'), JSON.stringify({
    task_id: 'task_fast_1',
    agent: 'dsh-mydesk',
    title: '快速接管',
    instruction: '快跑',
  }))

  let inFlight = 0
  let maxInFlight = 0
  const dispatched = []
  let resolveDone
  const claimedDone = new Promise((r) => { resolveDone = r })

  const router = {
    snapshot: async () => ({ tasks: [] }),
    dispatchRemote: async (spec) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise(r => setTimeout(r, 30))
      dispatched.push(spec.hubTaskId)
      inFlight--
      resolveDone()
      return { id: 'row_fast_1' }
    },
  }
  const sync = createSync({
    client: fakeClient(),
    logger: fakeLogger(),
    profile: 'desktop',
    stateFile: join(dir, 'sync-desktop.json'),
    router: () => router,
    options: { exchangeDir: exDir, exchangeIntervalMs: 25, mirror: false, notices: false, reapCheckMs: 0 },
  })

  const stop = sync.start()
  try {
    // Concurrent manual call while timer tick is running must be skipped by claimBusy
    const skipped = await sync.claimExchangeOnce()
    assert.equal(skipped.skipped, true)
    await claimedDone
    // Wait for the in-flight claimExchangeOnce() to finish saving state
    for (let i = 0; i < 40; i++) {
      try {
        await access(join(dir, 'sync-desktop.json'))
        break
      } catch {
        await new Promise(r => setTimeout(r, 10))
      }
    }
    assert.deepEqual(dispatched, ['task_fast_1'])
    assert.equal(maxInFlight, 1)
    assert.equal(sync.state.remote.row_fast_1?.hubTaskId, 'task_fast_1')
    await access(join(exDir, '.dsh-bridge.lock'))
  } finally {
    stop()
  }
  await assert.rejects(access(join(exDir, '.dsh-bridge.lock')), { code: 'ENOENT' })
})
