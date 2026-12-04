// 【目标笔记】: what the user set in one chat, kept apart from the conversation so it
// survives compaction and a 「更新」 into a fresh chat.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { GOAL_ITEM_LIMIT, GoalNotes, isTypedByUser, NOTE_HEAD, noteContextText, saidText, SAID_LIMIT, workerGoalsText } from '../lib/goals.js'

const dir = () => mkdtempSync(join(tmpdir(), 'goals-'))

test('an empty note still tells the chat to start one', () => {
  const notes = new GoalNotes(dir())
  const text = noteContextText(notes.get('session-a'))
  assert.ok(text.startsWith(NOTE_HEAD))
  assert.match(text, /goal_note/)
})

test('entries are kept per chat, on disk, and listed by kind with their ids', () => {
  const root = dir()
  const notes = new GoalNotes(root)
  const goal = notes.add('session-a', 'goal', '把登录页改成苹果官网风格')
  const rule = notes.add('session-a', 'constraint', '不要暴露内网 IP')
  notes.add('session-b', 'idea', '另一个对话的想法')
  assert.match(goal.id, /^g-[0-9a-f]{6}$/)
  // Same open entry twice is one entry.
  assert.equal(notes.add('session-a', 'goal', '把登录页改成苹果官网风格').id, goal.id)
  const fresh = new GoalNotes(root)
  const text = noteContextText(fresh.get('session-a'))
  assert.match(text, new RegExp(`\\[${goal.id}\\] 把登录页改成苹果官网风格`))
  assert.match(text, new RegExp(`\\[${rule.id}\\] 不要暴露内网 IP`))
  assert.doesNotMatch(text, /另一个对话/)
})

test('update, done and remove change one entry; done ones are listed last', () => {
  const notes = new GoalNotes(dir())
  const goal = notes.add('s', 'goal', '上线 v1')
  notes.update('s', goal.id, { text: '上线 v1（周五前）' })
  notes.update('s', goal.id, { done: true })
  const text = noteContextText(notes.get('s'))
  assert.match(text, /已经完成的：\n- \[g-[0-9a-f]{6}\] 上线 v1（周五前）/)
  assert.equal(notes.remove('s', goal.id), true)
  assert.equal(notes.get('s').items.length, 0)
  assert.throws(() => notes.update('s', goal.id, { done: true }), /no entry/)
  assert.throws(() => notes.add('s', 'goal', '   '), /empty/)
})

test('a full note drops finished entries, then old ideas, before refusing', () => {
  const notes = new GoalNotes(dir())
  const first = notes.add('s', 'goal', 'goal 0')
  notes.update('s', first.id, { done: true })
  for (let i = 1; i < GOAL_ITEM_LIMIT; i++) notes.add('s', i % 2 === 0 ? 'idea' : 'constraint', `entry ${String(i)}`)
  notes.add('s', 'goal', 'one more')
  const items = notes.get('s').items
  assert.equal(items.length, GOAL_ITEM_LIMIT)
  assert.ok(!items.some(item => item.id === first.id), 'the finished entry went first')
  notes.add('s', 'goal', 'and another')
  assert.ok(!notes.get('s').items.some(item => item.text === 'entry 2'), 'then the oldest idea')
})

test("the user's own words: only what they typed, newest kept, no repeats", () => {
  assert.equal(isTypedByUser('帮我把按钮改成蓝色'), true)
  assert.equal(isTypedByUser('【进度提醒】\n- 任务 r-1（x）已完成'), false)
  assert.equal(isTypedByUser('<system-reminder>…</system-reminder>'), false)
  assert.equal(isTypedByUser('   '), false)
  const notes = new GoalNotes(dir())
  for (let i = 0; i < SAID_LIMIT + 3; i++) notes.said('s', `第 ${String(i)} 句`)
  notes.said('s', `第 ${String(SAID_LIMIT + 2)} 句`)
  const said = notes.get('s').said
  assert.equal(said.length, SAID_LIMIT)
  assert.equal(said.at(-1).text, `第 ${String(SAID_LIMIT + 2)} 句`)
  const text = saidText(notes.get('s'), 2)
  assert.match(text, /用户最近亲口说的话/)
  assert.equal(text.split('\n').length, 3)
  assert.equal(saidText(notes.get('empty')), undefined)
})

test('「更新」 carries open entries, recent finished ones and the words into the new chat', () => {
  const root = dir()
  const notes = new GoalNotes(root)
  notes.add('old', 'goal', '目标 A')
  const done = notes.add('old', 'decision', '用 v2 字段')
  notes.update('old', done.id, { done: true })
  notes.add('old', 'idea', '加暗色主题')
  notes.said('old', '按苹果风格来')
  notes.add('new', 'goal', '目标 A')
  assert.equal(notes.carry('old', 'new'), 2, 'the goal the new chat already has is not doubled')
  const carried = notes.get('new')
  assert.equal(carried.from, 'old')
  assert.deepEqual(carried.items.map(item => item.text).sort(), ['加暗色主题', '用 v2 字段', '目标 A'].sort())
  assert.equal(carried.said.at(-1).text, '按苹果风格来')
  assert.equal(notes.carry('new', 'new'), 0)
  assert.ok(existsSync(join(root, 'new.json')))
  assert.equal(JSON.parse(readFileSync(join(root, 'new.json'), 'utf8')).from, 'old')
})

test('a worker gets the goals, requirements and decisions, not ideas or questions', () => {
  const notes = new GoalNotes(dir())
  notes.add('s', 'goal', '登录页改版')
  notes.add('s', 'constraint', '不要动后端')
  notes.add('s', 'idea', '也许加动画')
  notes.add('s', 'question', '要不要支持英文？')
  const text = workerGoalsText(notes.get('s'))
  assert.match(text, /登录页改版/)
  assert.match(text, /不要动后端/)
  assert.doesNotMatch(text, /动画|英文/)
  assert.equal(workerGoalsText(new GoalNotes(dir()).get('none')), undefined)
})
