// Unit & integration tests for staleQueuedHours, hubTaskId, pruneStaleQueued,
// and ctx.hostRouter cross-device dispatch/cancel/coordination-role APIs.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

import { apply } from '../lib/index.js'
import { TaskBoard } from '../lib/board.js'
import {
  DEFAULT_STALE_QUEUED_HOURS,
  PartitionConfigError,
  normalisePartitions,
  normaliseStaleQueuedHours,
} from '../lib/config.js'
import { buildSnapshot } from '../lib/snapshot.js'

const tempDirs = []
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'host-router-stale-remote-'))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

function fakeAgent(id, extra = {}) {
  return {
    id,
    session: { id, header: { id, cwd: 'E:/elsewhere', origin: 'user' } },
    ...extra,
  }
}

function harness() {
  const tools = new Map()
  const starts = []
  const interrupted = []
  const activations = []
  const agents = new Map()
  const services = new Map()
  const listeners = new Map()
  const cleanups = []
  const boardDir = scratch()

  const ctx = {
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
        return () => tools.delete(definition.name)
      },
    },
    logger: { info() {}, warn() {} },
    on(event, listener) {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
      return () => {
        const idx = list.indexOf(listener)
        if (idx >= 0) list.splice(idx, 1)
      }
    },
    emit(event, payload) {
      for (const listener of listeners.get(event) ?? []) listener(payload)
    },
    effect(run) {
      const dispose = run()
      if (typeof dispose === 'function') cleanups.push(dispose)
      return dispose
    },
    provide(name, value) {
      services.set(name, value)
    },
    set(name, value) {
      services.set(name, value)
    },
    get(name) {
      if (services.has(name)) return services.get(name)
      if (name === 'agents') return { get: id => agents.get(id) }
      if (name === 'sessionQuery') {
        return {
          async readSession(id) {
            return { session: { id }, events: [] }
          },
          async listSessions() {
            return []
          },
        }
      }
      if (name === 'subagents') {
        return {
          async startActivation(spec) {
            starts.push(spec)
            let settle
            const result = new Promise((resolve) => { settle = resolve })
            const activation = {
              childId: `child-${String(activations.length + 1)}`,
              name: `agent-${String(activations.length + 1)}`,
              result,
              async dispose() {},
              settle,
            }
            activations.push(activation)
            return activation
          },
          async sendMessage() {
            return 'message-1'
          },
          interrupt(targetId) {
            interrupted.push(targetId)
          },
        }
      }
      return undefined
    },
  }

  return {
    ctx,
    tools,
    starts,
    interrupted,
    activations,
    agents,
    services,
    boardDir,
    cleanup() {
      for (const dispose of cleanups.splice(0)) dispose()
    },
    call(name) {
      const definition = tools.get(name)
      assert.ok(definition !== undefined, `tool ${name} is not registered`)
      return (args, agent) => definition.execute(args, { agent, signal: new AbortController().signal })
    },
  }
}

const baseConfig = (overrides = {}) => ({
  boardDir: undefined,
  manager: false,
  quick: false,
  stallNoticeMinutes: 0,
  resumeDelayMs: 600_000,
  partitions: [
    {
      name: 'front',
      root: 'E:/work/front',
      include: ['src/**'],
      keywords: ['react'],
      workers: 2,
    },
    {
      name: 'state',
      root: 'E:/work/state',
      include: ['**/*.go'],
      keywords: ['go', 'kratos'],
      workers: 2,
    },
  ],
  ...overrides,
})

test('normaliseStaleQueuedHours validates default, zero, positive, and rejects invalid values', () => {
  assert.equal(DEFAULT_STALE_QUEUED_HOURS, 72)
  assert.equal(normaliseStaleQueuedHours(undefined), 72)
  assert.equal(normaliseStaleQueuedHours(0), 0)
  assert.equal(normaliseStaleQueuedHours(24), 24)
  assert.equal(normaliseStaleQueuedHours(0.5), 0.5)

  assert.throws(() => normaliseStaleQueuedHours(-1), PartitionConfigError)
  assert.throws(() => normaliseStaleQueuedHours(Number.NaN), PartitionConfigError)
  assert.throws(() => normaliseStaleQueuedHours(Number.POSITIVE_INFINITY), PartitionConfigError)
  assert.throws(() => normaliseStaleQueuedHours(/** @type {any} */ ('72')), PartitionConfigError)
})

test('TaskBoard persists hubTaskId across load/patch and buildSnapshot projects it onto TaskView', async () => {
  const dir = scratch()
  const now = new Date().toISOString()
  const board = await TaskBoard.open(dir)
  await board.add({
    id: 't-hub-1',
    partition: 'front',
    hubTaskId: 'hub-9001',
    subject: 'remote job',
    body: 'do remote work',
    state: 'queued',
    cwd: 'E:/work/front',
    priority: 1,
    level: 'worker',
    reason: 'explicit',
    because: ['named "front"'],
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  })
  await board.add({
    id: 't-local-1',
    partition: 'front',
    subject: 'local job',
    body: 'do local work',
    state: 'queued',
    cwd: 'E:/work/front',
    priority: 0,
    level: 'worker',
    reason: 'explicit',
    because: ['named "front"'],
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  })

  await board.patch('t-hub-1', { summary: 'patched' })
  const reopened = await TaskBoard.open(dir)
  assert.equal(reopened.get('t-hub-1')?.hubTaskId, 'hub-9001')
  assert.equal(reopened.get('t-hub-1')?.summary, 'patched')
  assert.equal(reopened.get('t-local-1')?.hubTaskId, undefined)

  const partitions = normalisePartitions(baseConfig().partitions, { workers: 2, manager: false })
  const snap = await buildSnapshot({
    board: reopened,
    partitions,
    sessionQuery: undefined,
    logger: { info() {}, warn() {} },
    isLive: () => false,
    readLog: async () => [],
  })
  const remoteView = snap.tasks.find(t => t.id === 't-hub-1')
  const localView = snap.tasks.find(t => t.id === 't-local-1')
  assert.equal(remoteView?.hubTaskId, 'hub-9001')
  assert.equal('hubTaskId' in localView, false)
})

test('startup pruneStaleQueued cancels old queued rows unless blocked on active dependsOn or disabled', async () => {
  const dir = scratch()
  const oldIso = new Date(Date.now() - 80 * 3600_000).toISOString()
  const freshIso = new Date().toISOString()
  const seed = await TaskBoard.open(dir)

  await seed.add({
    id: 't-active-dep',
    partition: 'front',
    subject: 'active prerequisite',
    body: 'running dep',
    state: 'running',
    cwd: 'E:/work/front',
    priority: 0,
    level: 'worker',
    reason: 'explicit',
    because: [],
    attempts: 1,
    createdAt: oldIso,
    updatedAt: oldIso,
  })
  await seed.add({
    id: 't-stale-free',
    partition: 'front',
    subject: 'stale queued',
    body: 'too old',
    state: 'queued',
    cwd: 'E:/work/front',
    priority: 0,
    level: 'worker',
    reason: 'explicit',
    because: [],
    attempts: 0,
    createdAt: oldIso,
    updatedAt: oldIso,
  })
  await seed.add({
    id: 't-fresh',
    partition: 'front',
    subject: 'fresh queued',
    body: 'recent',
    state: 'queued',
    cwd: 'E:/work/front',
    priority: 0,
    level: 'worker',
    reason: 'explicit',
    because: [],
    attempts: 0,
    createdAt: freshIso,
    updatedAt: freshIso,
  })
  // Note: TaskBoard.open(dir, runToken) reconciles orphaned running rows without sessionId to queued.
  // Give t-active-dep a sessionId? No, reconciled with sessionId becomes interrupted.
  // So test active dependsOn via a snapshot pass where t-active-dep is running in the live process.
  const h1 = harness()
  await apply(h1.ctx, baseConfig({ boardDir: dir, staleQueuedHours: 72 }))
  try {
    const afterBoard = await TaskBoard.open(dir)
    const stale = afterBoard.get('t-stale-free')
    assert.equal(stale?.state, 'cancelled')
    assert.equal(stale?.error, '排队超过 72 小时未开始，已自动清理')
    assert.equal(stale?.summary, '排队超时自动取消')
    assert.equal(afterBoard.get('t-fresh')?.state, 'queued')
  } finally {
    h1.cleanup()
  }

  // Verify staleQueuedHours: 0 disables cleanup.
  const dirDisabled = scratch()
  const seed2 = await TaskBoard.open(dirDisabled)
  await seed2.add({
    id: 't-stale-kept',
    partition: 'front',
    subject: 'stale kept',
    body: 'old but disabled',
    state: 'queued',
    cwd: 'E:/work/front',
    priority: 0,
    level: 'worker',
    reason: 'explicit',
    because: [],
    attempts: 0,
    createdAt: oldIso,
    updatedAt: oldIso,
  })
  const h2 = harness()
  await apply(h2.ctx, baseConfig({ boardDir: dirDisabled, staleQueuedHours: 0 }))
  try {
    const afterDisabled = await TaskBoard.open(dirDisabled)
    assert.equal(afterDisabled.get('t-stale-kept')?.state, 'queued')
  } finally {
    h2.cleanup()
  }

  // Verify runtime pruneStaleQueued (via throttled snapshot pass) preserves queued rows
  // whose dependsOn references an active (dispatched/running) task, while cancelling
  // independent stale queued rows.
  const h3 = harness()
  const root = fakeAgent('root-stale')
  h3.agents.set(root.id, root)
  await apply(h3.ctx, baseConfig({
    boardDir: h3.boardDir,
    staleQueuedHours: 1,
    partitions: [
      { name: 'front', root: 'E:/work/front', include: ['src/**'], keywords: ['react'], workers: 1 },
    ],
  }))
  const realNow = Date.now
  try {
    const dep = await h3.call('route_task')({ text: 'active dep', partition: 'front' }, root)
    assert.equal(dep.state, 'dispatched')
    const waitingOnDep = await h3.call('route_task')({
      text: 'depends on active task',
      partition: 'front',
      depends_on: [dep.task],
    }, root)
    assert.equal(waitingOnDep.state, 'queued')
    const independent = await h3.call('route_task')({
      text: 'independent queued task',
      partition: 'front',
    }, root)
    assert.equal(independent.state, 'queued')

    // Advance clock past both the 60s snapshot prune throttle and the 1h stale limit.
    const futureNow = realNow() + 2 * 3600_000
    Date.now = () => futureNow
    const router = h3.services.get('hostRouter')
    const snap = await router.snapshot()
    const depView = snap.tasks.find(t => t.id === waitingOnDep.task)
    const indView = snap.tasks.find(t => t.id === independent.task)
    assert.equal(depView?.state, 'queued', 'queued task waiting on active dependsOn must NOT be pruned')
    assert.equal(indView?.state, 'cancelled', 'independent stale queued task must be pruned')
    assert.equal(indView?.error, '排队超过 1 小时未开始，已自动清理')
    const indRow = (await TaskBoard.open(h3.boardDir)).get(independent.task)
    assert.equal(indRow?.summary, '排队超时自动取消')
  } finally {
    Date.now = realNow
    h3.cleanup()
  }
})

test('ctx.hostRouter exposes ready, idempotent dispatchRemote, cancelTask (by taskId and hubTaskId), and setCoordinationRole', async () => {
  const h = harness()
  const root = fakeAgent('root-chat')
  h.agents.set(root.id, root)
  await apply(h.ctx, baseConfig({ boardDir: h.boardDir }))
  try {
    const router = h.services.get('hostRouter')
    assert.ok(router !== undefined, 'ctx.hostRouter should be published')
    assert.equal(router.ready(), true)

    // Establish lastCaller via route_task or directly test queued then active dispatch.
    await h.call('route_task')({ text: 'warmup react check', partition: 'front' }, root)
    assert.equal(h.starts.length, 1)

    // 1. dispatchRemote by explicit workspace fallback + idempotency
    const r1 = await router.dispatchRemote({
      hubTaskId: 'hub-101',
      title: 'Fix Go service',
      instruction: 'Check kratos handler',
      workspace: 'state',
      priority: 5,
    })
    assert.equal(r1.existing, false)
    assert.equal(r1.partition, 'state')
    assert.equal(r1.state, 'dispatched')

    const r1Dup = await router.dispatchRemote({
      hubTaskId: 'hub-101',
      title: 'Fix Go service duplicate',
      instruction: 'Check kratos handler again',
      workspace: 'state',
    })
    assert.equal(r1Dup.existing, true)
    assert.equal(r1Dup.taskId, r1.taskId)
    assert.equal(r1Dup.partition, 'state')

    // Snapshot includes hubTaskId
    const snap = await router.snapshot()
    const view = snap.tasks.find(t => t.id === r1.taskId)
    assert.equal(view?.hubTaskId, 'hub-101')

    // 2. dispatchRemote with unknown partition falls back to route({ text })
    const r2 = await router.dispatchRemote({
      hubTaskId: 'hub-102',
      title: 'React form tweak',
      instruction: 'Fix the react button alignment',
      partition: 'nonexistent-partition',
    })
    assert.equal(r2.existing, false)
    assert.equal(r2.partition, 'front')

    // 3. cancelTask by hubTaskId interrupts live worker and sets custom/default reason
    const cancelledByHub = await router.cancelTask('hub-101', 'leader 改派')
    assert.equal(cancelledByHub, true)
    const afterCancel1 = (await TaskBoard.open(h.boardDir)).get(r1.taskId)
    assert.equal(afterCancel1?.state, 'cancelled')
    assert.equal(afterCancel1?.error, 'leader 改派')
    assert.ok(h.interrupted.length >= 1)

    // Already settled -> false
    assert.equal(await router.cancelTask('hub-101'), false)
    assert.equal(await router.cancelTask('unknown-id'), false)

    // 4. cancelTask by local taskId uses default reason
    const cancelledById = await router.cancelTask(r2.taskId)
    assert.equal(cancelledById, true)
    const afterCancel2 = (await TaskBoard.open(h.boardDir)).get(r2.taskId)
    assert.equal(afterCancel2?.state, 'cancelled')
    assert.equal(afterCancel2?.error, '远端已取消')

    // 5. setCoordinationRole injects router:hub-role runtime context
    const contexts = new Map()
    const chatAgent = fakeAgent('chat-role-test', {
      ctx: {
        systemPrompt: {
          section() {},
          context(entry) {
            contexts.set(entry.name, entry)
          },
        },
      },
    })
    h.ctx.emit('agent/created', { agent: chatAgent })
    const roleCtx = contexts.get('router:hub-role')
    assert.ok(roleCtx !== undefined, 'router:hub-role context should be registered')
    assert.equal(roleCtx.text(), '')

    router.setCoordinationRole({ role: 'leader', profile: 'main-pc' })
    assert.equal(
      roleCtx.text(),
      '【多设备协同角色】你是 Leader（总控，profile=main-pc）。跨设备任务统一由你派发、追踪和向用户汇报；发现执行方离线或死任务时可以取消、重试或改派。',
    )

    router.setCoordinationRole({ role: 'follower', leaderId: 'desktop-1', profile: 'laptop' })
    assert.equal(
      roleCtx.text(),
      '【多设备协同角色】你是本机执行方（profile=laptop，Leader 为 desktop-1）。你负责执行本机工作区的任务；云端派来的任务做完后会自动回传给 Leader，不需要重复通知。',
    )

    router.setCoordinationRole(undefined)
    assert.equal(roleCtx.text(), '')
  } finally {
    h.cleanup()
  }
})

test('dispatchRemote matches partitions by exact name, case-insensitive name, root basename, then route fallback', async () => {
  const h = harness()
  const root = fakeAgent('root-match')
  h.agents.set(root.id, root)
  await apply(h.ctx, baseConfig({
    boardDir: h.boardDir,
    partitions: [
      {
        name: 'rca-ab-test',
        root: 'E:/work/rca',
        include: ['**'],
        keywords: ['experiment'],
        workers: 4,
      },
      {
        name: 'DeepSeek-Harness',
        root: 'E:/work/dsh-warroom',
        include: ['**'],
        keywords: ['router'],
        workers: 4,
      },
      {
        name: 'Front',
        root: 'E:/work/ui-app',
        include: ['**'],
        keywords: ['react'],
        workers: 4,
      },
    ],
  }))
  try {
    const router = h.services.get('hostRouter')
    await h.call('route_task')({ text: 'warmup', partition: 'Front' }, root)

    // 1. Exact entry.name match beats root basename match
    const rExact = await router.dispatchRemote({
      hubTaskId: 'hub-match-1',
      instruction: 'some generic task',
      partition: 'rca',
      workspace: 'Front',
    })
    assert.equal(rExact.partition, 'Front')

    // 2. Case-insensitive entry.name match
    const rCaseName = await router.dispatchRemote({
      hubTaskId: 'hub-match-2',
      instruction: 'some generic task',
      workspace: 'deepseek-harness',
    })
    assert.equal(rCaseName.partition, 'DeepSeek-Harness')

    // 3. Case-insensitive path.basename(entry.root) match via workspace
    const rBasenameWorkspace = await router.dispatchRemote({
      hubTaskId: 'hub-match-3',
      instruction: 'investigate anomaly',
      workspace: 'RCA',
    })
    assert.equal(rBasenameWorkspace.partition, 'rca-ab-test')

    // 4. Case-insensitive path.basename(entry.root) match via partition
    const rBasenamePartition = await router.dispatchRemote({
      hubTaskId: 'hub-match-4',
      instruction: 'update plugin config',
      partition: 'DSH-Warroom',
    })
    assert.equal(rBasenamePartition.partition, 'DeepSeek-Harness')

    // 5. Neither name nor basename matches -> falls back to route({ text })
    const rFallback = await router.dispatchRemote({
      hubTaskId: 'hub-match-5',
      instruction: 'fix react button style',
      workspace: 'unmatched-repo',
    })
    assert.equal(rFallback.partition, 'Front')
  } finally {
    h.cleanup()
  }
})
