import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DESK_LANES, LANES, STALE_OFFLINE_MINUTES,
  agentGroups, answerable, cleanTaskNote, clearActionOf, deviceFiltersOf, deviceOf,
  durationParts, fallbackReason, fallbackTasks, isStaleTask, isSuspendedTask,
  laneOf, lanesOf, matchesQuery, needOf, needsYou, percentOf, registeredBy,
  retryable, selfParts, selfWorkers, stageOf, taskTreeOf, timeline,
} from '../src/client/desk.ts'
import { activityFreshness, summarizeError, todoProgressOf } from '../src/client/format.ts'

const task = (over = {}) => ({ task_id: 't', agent: 'pool:code', type: 'code', title: 'x', status: 'running', priority: 'normal', attempts: 1, created_at: '2026-11-24T10:00:00.000Z', depends_on: [], ...over })
const agent = (over = {}) => ({ agent_id: 'a', capabilities: [], revoked: false, online: true, running_tasks: [], ...over })

test('lanes: status and stage decide; a question waits on you even before it ends', () => {
  assert.equal(laneOf(task({ status: 'pending' })), 'queued')
  assert.equal(laneOf(task({ status: 'accepted' })), 'claimed')
  assert.equal(laneOf(task({ status: 'running', stage: 'step' })), 'running')
  assert.equal(laneOf(task({ status: 'running', stage: 'needs_input' })), 'waiting')
  assert.equal(laneOf(task({ status: 'completed', result: { status: 'partial', needs_input: 'keep the old API?', output_count: 0 } })), 'waiting')
  assert.equal(laneOf(task({ status: 'completed', result: { status: 'completed', output_count: 0 } })), 'ended')
  for (const status of ['failed', 'cancelled', 'dead']) assert.equal(laneOf(task({ status })), 'ended')
  assert.deepEqual(LANES, ['queued', 'claimed', 'running', 'stale', 'suspended', 'waiting', 'ended'])
})

test('lanesOf: newest activity first, the queue oldest first', () => {
  const lanes = lanesOf([
    task({ task_id: 'q1', status: 'pending', created_at: '2026-11-24T09:00:00.000Z' }),
    task({ task_id: 'q2', status: 'pending', created_at: '2026-11-24T11:00:00.000Z' }),
    task({ task_id: 'r1', updated_at: '2026-11-24T10:05:00.000Z' }),
    task({ task_id: 'r2', updated_at: '2026-11-24T10:09:00.000Z' }),
  ])
  assert.deepEqual(lanes.queued.map(t => t.task_id), ['q1', 'q2'])
  assert.deepEqual(lanes.running.map(t => t.task_id), ['r2', 'r1'])
  assert.deepEqual(lanes.ended, [])
})

test('agents grouped by profile, then machine, then unlabelled; dormant and revoked apart', () => {
  const { groups, dormant } = agentGroups([
    agent({ agent_id: 'b', dsh_profile: 'web' }), agent({ agent_id: 'c', node: 'mydesk' }), agent({ agent_id: 'd' }),
    agent({ agent_id: 'e', dsh_profile: 'api' }), agent({ agent_id: 'f', dsh_profile: 'web', dormant: true }), agent({ agent_id: 'g', revoked: true }),
  ])
  assert.deepEqual(groups.map(g => [g.kind, g.key, g.agents.map(a => a.agent_id)]), [
    ['profile', 'api', ['e']], ['profile', 'web', ['b']], ['node', 'mydesk', ['c']], ['none', '', ['d']],
  ])
  assert.deepEqual(dormant.map(a => a.agent_id), ['f', 'g'])
})

test('DSH partition workers come from the unfinished local tasks they hold', () => {
  assert.deepEqual(selfParts('dsh-self/web/front'), { profile: 'web', partition: 'front' })
  assert.deepEqual(selfParts('quick-mydesk'), {})
  const workers = selfWorkers([
    task({ task_id: 'l1', origin: { kind: 'local', executor: 'dsh-self/web/front' }, dsh_profile: 'web' }),
    task({ task_id: 'l2', origin: { kind: 'local', executor: 'dsh-self/web/front' }, quiet: true }),
    task({ task_id: 'l3', origin: { kind: 'local', executor: 'dsh-self/web/state' }, status: 'completed' }),
    task({ task_id: 'c1', origin: { kind: 'controller' } }),
  ])
  assert.deepEqual([...workers.keys()], ['web'])
  const [front] = workers.get('web')
  assert.deepEqual([front.id, front.partition, front.tasks.map(t => t.task_id), front.quiet], ['dsh-self/web/front', 'front', ['l1', 'l2'], 1])
})

test('fallback: only tasks DSH took over, with the reason read from history', () => {
  const rows = fallbackTasks([task({ task_id: 'f1', fallback_by: 'dsh-cloud' }), task({ task_id: 'l1', fallback_by: 'dsh-local', origin: { kind: 'local' } }), task({ task_id: 'n' })])
  assert.deepEqual(rows.map(t => t.task_id), ['f1'])
  assert.equal(fallbackReason([{ event: 'fallback', message: 'no worker for it is online; DSH (x) does it itself' }]), 'nobody-online')
  assert.equal(fallbackReason([{ event: 'fallback', message: 'nobody took it in time; DSH (x) does it itself' }]), 'waited-out')
  assert.equal(fallbackReason([{ event: 'created' }]), undefined)
})

test('timeline: newest first, empty keep-alives and repeated steps dropped', () => {
  const events = timeline([
    { at: '1', event: 'created' },
    { at: '2', event: 'progress' },
    { at: '3', event: 'progress', stage: 'step', message: 'tests' },
    { at: '4', event: 'progress', stage: 'step', message: 'tests' },
    { at: '5', event: 'progress', stage: 'needs_input', message: 'keep it?' },
  ])
  assert.deepEqual(events.map(e => e.at), ['5', '3', '1'])
  assert.equal(stageOf(task({ status: 'completed', stage: 'uploading' })), undefined)
  assert.equal(stageOf(task({ stage: 'blocked' })), 'blocked')
})

test('registeredBy: reads the hub line for a task DSH runs itself', () => {
  assert.deepEqual(registeredBy({ event: 'registered', message: 'dsh-cloud runs it itself (dsh-self/web/demo)' }), { by: 'dsh-cloud', executor: 'dsh-self/web/demo' })
  assert.deepEqual(registeredBy({ event: 'registered', message: 'dsh-cloud runs it itself' }), { by: 'dsh-cloud' })
  assert.equal(registeredBy({ event: 'created', message: 'dsh-cloud runs it itself' }), undefined)
  assert.equal(registeredBy({ event: 'registered', message: 'something else' }), undefined)
})

test('等你回复: a handed-back question waits until someone deals with it, and every row there can be cleared', () => {
  // A worker that hands the task back with a question ends as failed on the hub.
  const asked = task({ status: 'failed', result: { status: 'failed', needs_input: '越界：请改派给 worker', output_count: 0 } })
  assert.equal(laneOf(asked), 'waiting')
  assert.equal(clearActionOf(asked), 'ack')
  // Put away (or past its expiry): it leaves the lane at once.
  assert.equal(laneOf({ ...asked, acknowledged: true }), 'ended')
  assert.equal(laneOf({ ...asked, in_history: true }), 'ended')
  // Still open and asking: the way out is to cancel it.
  const open = task({ status: 'running', stage: 'needs_input' })
  assert.equal(laneOf(open), 'waiting')
  assert.equal(clearActionOf(open), 'cancel')
  // A plain failure is not a question.
  assert.equal(laneOf(task({ status: 'failed', result: { status: 'failed', output_count: 0 } })), 'ended')
})

test('waiting_input: in the 等你回复 lane and answerable here; local tasks and ended tasks are not', () => {
  assert.equal(laneOf(task({ status: 'waiting_input', question: 'which branch?' })), 'waiting')
  assert.equal(answerable(task({ status: 'waiting_input' })), true)
  assert.equal(answerable(task({ status: 'running', stage: 'needs_input', question: 'ok?' })), true)
  assert.equal(answerable(task({ status: 'running', stage: 'step' })), false)
  assert.equal(answerable(task({ status: 'completed', question: 'late' })), false)
  assert.equal(answerable(task({ status: 'waiting_input', origin: { kind: 'local' } })), false)
})

test('durationParts and percentOf: short readable numbers, nothing for missing values', () => {
  assert.deepEqual(durationParts(45_000), { value: '45', unit: 's' })
  assert.deepEqual(durationParts(12 * 60_000), { value: '12', unit: 'm' })
  assert.deepEqual(durationParts(3.5 * 3_600_000), { value: '3.5', unit: 'h' })
  assert.deepEqual(durationParts(15 * 3_600_000), { value: '15', unit: 'h' })
  assert.deepEqual(durationParts(2.1 * 86_400_000), { value: '2.1', unit: 'd' })
  assert.equal(durationParts(undefined), undefined)
  assert.equal(durationParts(-1), undefined)
  assert.equal(percentOf(0.125), '13%')
  assert.equal(percentOf(0), '0%')
  assert.equal(percentOf(undefined), undefined)
})

test('busy counts only the tasks the DSH is really on, not its whole unfinished queue', () => {
  const workers = selfWorkers([
    task({ task_id: 'run1', origin: { kind: 'local', executor: 'dsh-self/desktop/quick' } }),
    task({ task_id: 'run2', origin: { kind: 'local', executor: 'dsh-self/desktop/quick' }, status: 'accepted' }),
    task({ task_id: 'queued', origin: { kind: 'local', executor: 'dsh-self/desktop/quick' }, status: 'pending' }),
    task({ task_id: 'quiet', origin: { kind: 'local', executor: 'dsh-self/desktop/quick' }, quiet: true }),
    task({ task_id: 'done', origin: { kind: 'local', executor: 'dsh-self/desktop/quick' }, status: 'completed' }),
  ])
  const [quick] = workers.get('desktop')
  assert.equal(quick.tasks.length, 4, 'everything unfinished it holds')
  assert.equal(quick.busy, 2, 'the panel shows this: running + accepted, not gone quiet')
  assert.equal(quick.waiting, 2, 'the queued one and the one past its lease wait for it')
  assert.notEqual(quick.busy, quick.tasks.length, 'the whole queue is not work in progress')
})

test('needOf: a question asks for an answer; an unhandled failure asks to be retried or put away', () => {
  assert.equal(needOf(task({ status: 'running', stage: 'needs_input' })), 'answer')
  assert.equal(needOf(task({ status: 'completed', result: { status: 'partial', needs_input: 'which branch?', output_count: 0 } })), 'answer')
  assert.equal(needOf(task({ status: 'failed' })), 'failed')
  assert.equal(needOf(task({ status: 'dead' })), 'failed')
  assert.equal(needOf(task({ status: 'failed', acknowledged: true })), undefined)
  assert.equal(needOf(task({ status: 'failed', in_history: true })), undefined)
  for (const status of ['pending', 'accepted', 'running', 'completed', 'cancelled']) assert.equal(needOf(task({ status })), undefined)
})

test('needsYou: questions first, then failures, newest first within each', () => {
  const list = needsYou([
    task({ task_id: 'f-old', status: 'failed', updated_at: '2026-11-24T10:01:00.000Z' }),
    task({ task_id: 'run', status: 'running' }),
    task({ task_id: 'q-old', status: 'running', stage: 'needs_input', updated_at: '2026-11-24T10:02:00.000Z' }),
    task({ task_id: 'f-new', status: 'dead', updated_at: '2026-11-24T10:09:00.000Z' }),
    task({ task_id: 'q-new', status: 'running', stage: 'needs_input', updated_at: '2026-11-24T10:08:00.000Z' }),
  ])
  assert.deepEqual(list.map(t => t.task_id), ['q-new', 'q-old', 'f-new', 'f-old'])
  assert.deepEqual(DESK_LANES, ['running', 'claimed', 'stale', 'queued', 'suspended', 'ended'])
})

test('matchesQuery: every word must appear somewhere, any case; empty matches all', () => {
  const row = task({ task_id: 'ui_t04', title: 'Build the Login page', agent: 'pool:code', assigned_to: 'mac-studio', dsh_profile: 'web', origin: { kind: 'local', executor: 'dsh-web' } })
  assert.equal(matchesQuery(row, ''), true)
  assert.equal(matchesQuery(row, '  '), true)
  assert.equal(matchesQuery(row, 'login'), true)
  assert.equal(matchesQuery(row, 'LOGIN mac'), true)
  assert.equal(matchesQuery(row, 'ui_t04'), true)
  assert.equal(matchesQuery(row, 'dsh-web'), true)
  assert.equal(matchesQuery(row, 'login win'), false)
})

test('retryable: only a task that ended without success', () => {
  for (const status of ['failed', 'dead', 'cancelled']) assert.equal(retryable(task({ status })), true)
  for (const status of ['pending', 'accepted', 'running', 'completed']) assert.equal(retryable(task({ status })), false)
})

test('summarizeError: classifies Cloudflare 520 HTML, 429, 401, timeout, network, workspace, and cleans fallback', () => {
  const cfHtml = '<!DOCTYPE html><html><head><title>api.example.com | 520: Web server is returning an unknown error</title></head><body>Cloudflare</body></html>'
  const cf = summarizeError({ code: 'HTTP_520', message: cfHtml, retryable: false })
  assert.equal(cf.text, '模型网关 520（上游临时异常），可重试')
  assert.equal(cf.retryable, true)
  assert.equal(cf.hasRaw, true)

  const gw = summarizeError({ message: 'Status 502 Bad Gateway', retryable: false })
  assert.equal(gw.text, '模型网关 502（上游临时异常），可重试')
  assert.equal(gw.retryable, true)

  const rl = summarizeError({ code: 'RATE_LIMIT', message: 'HTTP 429 Too Many Requests', retryable: true })
  assert.equal(rl.text, '触发限流（429），稍后可重试')
  assert.equal(rl.retryable, true)

  const auth = summarizeError({ code: 'AUTH', message: '401 Unauthorized: invalid api key', retryable: false })
  assert.equal(auth.text, '鉴权失败（需检查令牌或登录状态）')
  assert.equal(auth.retryable, false)

  const timeout = summarizeError({ code: 'EXEC_TIMEOUT', message: 'command timed out after 300s', retryable: true })
  assert.equal(timeout.text, '执行超时，可重试或调大时限')
  assert.equal(timeout.retryable, true)

  const net = summarizeError({ message: 'ECONNREFUSED 127.0.0.1:7890', retryable: false })
  assert.equal(net.text, '网络连接失败，可重试')
  assert.equal(net.retryable, true)

  const ws = summarizeError({ code: 'WORKSPACE_MISSING', message: '/missing/dir', retryable: false })
  assert.equal(ws.text, '工作区未配置或路径不存在')
  assert.equal(ws.retryable, false)

  const hubSummary = summarizeError({ code: 'X', summary: '自定义摘要', message: 'raw detail', retryable: true })
  assert.deepEqual(hubSummary, { text: '自定义摘要', retryable: true, hasRaw: true })

  const longLine = `<div>  ${'a'.repeat(180)}  </div>\nsecond line`
  const fb = summarizeError({ message: longLine, retryable: false })
  assert.equal(fb.text.length, 140)
  assert.equal(fb.text.endsWith('…'), true)
  assert.equal(fb.hasRaw, true)
})

test('activityFreshness: fresh (<10m), quiet (10..20m), stale (>=20m) using priority timestamps', () => {
  const now = Date.parse('2026-11-24T11:00:00.000Z')
  assert.equal(activityFreshness({ last_activity_at: '2026-11-24T10:55:00.000Z', updated_at: '2026-11-24T10:00:00.000Z' }, now).tone, 'fresh')
  assert.equal(activityFreshness({ session_updated_at: '2026-11-24T10:46:00.000Z', created_at: '2026-11-24T09:00:00.000Z' }, now).tone, 'quiet')
  const stale = activityFreshness({ updated_at: '2026-11-24T10:35:00.000Z' }, now)
  assert.equal(stale.tone, 'stale')
  assert.equal(stale.ageMs, 25 * 60_000)
})

test('todoProgressOf: reads structured todos or parses leading [done/total] / done/total message', () => {
  assert.deepEqual(
    todoProgressOf({ todos: { done: 3, total: 7, current: '写单元测试' } }),
    { done: 3, total: 7, current: '写单元测试', ratio: '3/7', percent: 43 },
  )
  assert.deepEqual(
    todoProgressOf({ message: '[2/5] 更新样式' }),
    { done: 2, total: 5, current: '更新样式', ratio: '2/5', percent: 40 },
  )
  assert.deepEqual(
    todoProgressOf({ message: '3/4 构建客户端' }),
    { done: 3, total: 4, current: '构建客户端', ratio: '3/4', percent: 75 },
  )
  assert.equal(todoProgressOf({ message: '2026/11/24 daily build' }), undefined)
  assert.equal(todoProgressOf({ message: '5/3 invalid' }), undefined)
})

test('isSuspendedTask and isStaleTask: suspended & stale lane classification', () => {
  const now = Date.parse('2026-11-24T12:00:00.000Z')
  assert.equal(STALE_OFFLINE_MINUTES, 30)

  const suspByPhase = task({ status: 'running', phase: 'suspended' })
  const suspByMsg = task({ status: 'running', stage: 'blocked', message: '已挂起：等待前置任务完成' })
  assert.equal(isSuspendedTask(suspByPhase), true)
  assert.equal(isSuspendedTask(suspByMsg), true)
  assert.equal(laneOf(suspByPhase, now), 'suspended')
  assert.equal(laneOf(suspByMsg, now), 'suspended')
  assert.equal(isSuspendedTask(task({ status: 'completed', phase: 'suspended' })), false)

  // Local pending task older than 30 min -> stale
  const oldLocalPending = task({ status: 'pending', origin: { kind: 'local', executor: 'dsh-self/mac/p1' }, updated_at: '2026-11-24T11:20:00.000Z' })
  assert.equal(isStaleTask(oldLocalPending, now), true)
  assert.equal(laneOf(oldLocalPending, now), 'stale')

  // Local pending task younger than 30 min -> queued
  const freshLocalPending = task({ status: 'pending', origin: { kind: 'local' }, updated_at: '2026-11-24T11:50:00.000Z' })
  assert.equal(isStaleTask(freshLocalPending, now), false)
  assert.equal(laneOf(freshLocalPending, now), 'queued')

  // Without now: only quiet && pending local task is stale
  assert.equal(isStaleTask(task({ status: 'pending', origin: { kind: 'local' }, quiet: true })), true)
  assert.equal(isStaleTask(task({ status: 'running', origin: { kind: 'local' }, quiet: true })), false)

  // Non-local running task whose assigned agent is offline for >= 30 min -> stale
  const offlineAgent = agent({ agent_id: 'win-box', online: false, status: 'offline' })
  const onlineAgent = agent({ agent_id: 'mac-box', online: true, status: 'online' })
  const orphaned = task({ status: 'running', assigned_to: 'win-box', last_activity_at: '2026-11-24T11:10:00.000Z' })
  const healthy = task({ status: 'running', assigned_to: 'mac-box', last_activity_at: '2026-11-24T11:10:00.000Z' })
  assert.equal(isStaleTask(orphaned, now, [offlineAgent, onlineAgent]), true)
  assert.equal(laneOf(orphaned, now, [offlineAgent, onlineAgent]), 'stale')
  assert.equal(isStaleTask(healthy, now, [offlineAgent, onlineAgent]), false)
  assert.equal(laneOf(healthy, now, [offlineAgent, onlineAgent]), 'running')

  // Finished, waiting_input, and suspended are never stale
  assert.equal(isStaleTask(task({ status: 'completed', origin: { kind: 'local' }, quiet: true }), now), false)
  assert.equal(isStaleTask(task({ status: 'waiting_input', origin: { kind: 'local' }, quiet: true }), now), false)
  assert.equal(isStaleTask(suspByPhase, now, [offlineAgent]), false)
})

test('stageOf returns undefined for pending; cleanTaskNote suppresses raw tool noise and summarizes errors', () => {
  assert.equal(stageOf(task({ status: 'pending', stage: 'step' })), undefined)
  assert.equal(stageOf(task({ status: 'running', stage: 'step' })), 'step')

  assert.equal(cleanTaskNote(task({ status: 'pending', message: '正在用 bash' })), undefined)
  assert.equal(cleanTaskNote(task({ status: 'pending', message: '等待空闲 worker' })), '等待空闲 worker')
  assert.equal(cleanTaskNote(task({ status: 'running', todos: { done: 2, total: 4, current: '运行测试' } })), '运行测试')
  assert.equal(
    cleanTaskNote(task({ status: 'failed', result: { status: 'failed', error: { message: '<!DOCTYPE html><title>520</title>', retryable: false }, output_count: 0 } })),
    '模型网关 520（上游临时异常），可重试',
  )
})

test('deviceOf, deviceFiltersOf, and taskTreeOf', () => {
  assert.equal(deviceOf(task({ node: 'mac-studio', dsh_profile: 'web', agent: 'pool:code' })), 'mac-studio')
  assert.equal(deviceOf(task({ dsh_profile: 'web', agent: 'pool:code' })), 'web')
  assert.equal(deviceOf(task({ origin: { kind: 'local', executor: 'dsh-self/laptop/p1' }, agent: 'pool:code' })), 'laptop')

  const filters = deviceFiltersOf(
    [
      task({ task_id: 't1', status: 'running', node: 'mac-studio' }),
      task({ task_id: 't2', status: 'completed', node: 'mac-studio' }),
      task({ task_id: 't3', status: 'pending', dsh_profile: 'win-pc' }),
    ],
    [
      agent({ agent_id: 'a1', node: 'mac-studio', online: true, status: 'online' }),
      agent({ agent_id: 'a2', dsh_profile: 'win-pc', online: false, status: 'offline' }),
    ],
  )
  assert.deepEqual(filters, [
    { key: 'mac-studio', label: 'mac-studio', online: true, active: 1, total: 2 },
    { key: 'win-pc', label: 'win-pc', online: false, active: 1, total: 1 },
  ])

  const tree = taskTreeOf([
    task({ task_id: 'p1', title: 'Parent' }),
    task({ task_id: 'c1', title: 'Child 1', parent_task_id: 'p1' }),
    task({ task_id: 'c2', title: 'Child 2', parent_task_id: 'p1' }),
    task({ task_id: 'orphan', title: 'Orphan', parent_task_id: 'missing' }),
  ])
  assert.deepEqual(tree.roots.map(t => t.task_id), ['p1', 'orphan'])
  assert.deepEqual((tree.childrenByParent.get('p1') ?? []).map(t => t.task_id), ['c1', 'c2'])
})
