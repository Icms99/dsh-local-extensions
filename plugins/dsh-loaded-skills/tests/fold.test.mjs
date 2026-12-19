import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  LOADED_SKILLS_KEY,
  LOADED_SKILLS_STATE_VERSION,
  applyLoadedSkillsEvent,
  initialLoadedSkillsState,
  loadedSkillsProjection,
  loadedSkillsStateSchema,
  loadedSkillsView,
  loadedSkillsViewSchema,
} from '../lib/fold.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixture = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'session-synthetic.json'), 'utf8'))

function fold(events) {
  let state = initialLoadedSkillsState()
  for (const event of events) state = applyLoadedSkillsEvent(state, event)
  loadedSkillsStateSchema.parse(state)
  return state
}

test('synthetic session fixture rebuilds four unique skills and truthful counts', () => {
  const state = fold(fixture.events)
  const view = loadedSkillsViewSchema.parse(loadedSkillsView(state))
  assert.equal(loadedSkillsProjection.key, LOADED_SKILLS_KEY)
  assert.equal(loadedSkillsProjection.stateVersion, LOADED_SKILLS_STATE_VERSION)
  assert.notEqual(loadedSkillsProjection.wire.summary, false, 'the follow baseline includes summary keys')
  assert.deepEqual(view.skills.map(skill => skill.name), ['alpha', 'beta', 'gamma', 'delta'])
  assert.equal(view.totalSkills, 4)
  assert.equal(view.totalLoads, 6)
  assert.deepEqual(view.skills.map(skill => skill.count), [1, 3, 1, 1])
  assert.equal(view.skills[0].latestAt, 1700000000210)
  assert.equal(view.skills[1].latestAt, 1700000000310)
  assert.equal(view.skills[2].latestAt, 1700000000410)
  assert.equal(view.skills[3].latestAt, 1700000000510)
  assert.equal(view.skills[1].target.kind, 'tool')
  assert.equal(view.skills[1].target.callId, 'call_beta_tool')
  assert.equal(view.skills[1].target.seq, 40)
  assert.equal(view.skills[2].target.resultSeq, 51, 'a replacement result must not replace the original load timestamp')
  assert.equal(fixture.sourceSession, 'synthetic-loaded-skills-demo')
})

test('fold is immutable, ignores unrelated events, and keeps view identity on pending changes', () => {
  const start = initialLoadedSkillsState()
  const afterIrrelevant = applyLoadedSkillsEvent(start, { type: 'session/title', seq: 1, time: 1, data: {} })
  assert.equal(afterIrrelevant, start)
  const call = {
    type: 'tool/call', seq: 10, time: 1000,
    data: { callId: 'c1', name: 'skill', arguments: '{"name":"alpha"}', turn: 1, step: 1 },
  }
  const pending = applyLoadedSkillsEvent(start, call)
  assert.notEqual(pending, start)
  assert.equal(pending.records, start.records)
  assert.equal(loadedSkillsView(pending), loadedSkillsView(start))
  const result = {
    type: 'tool/result', seq: 11, time: 1005,
    data: { message: { role: 'tool', toolCallId: 'c1', isError: false, content: [{ type: 'text', text: '<skill_content name="alpha">…' }] } },
  }
  const loaded = applyLoadedSkillsEvent(pending, result)
  assert.equal(loadedSkillsView(loaded).skills[0].count, 1)
  assert.notEqual(loadedSkillsView(loaded), loadedSkillsView(start))
  assert.equal(loadedSkillsProjection.init({}, 0).version, 1)
})

test('failed, malformed, ordinary text, and catalog entries never count', () => {
  const events = [
    { type: 'user/message', seq: 1, time: 10, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '我加载了 /alpha 这个 skill' }] } },
    { type: 'user/message', seq: 2, time: 20, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '<system-reminder>Available skills: <available_skills><skill_content name="alpha"></skill_content></available_skills></system-reminder>' }] } },
    { type: 'tool/call', seq: 3, time: 30, data: { callId: 'bad-args', name: 'skill', arguments: '{broken', turn: 1, step: 1 } },
    { type: 'tool/call', seq: 4, time: 40, data: { callId: 'fail', name: 'skill', arguments: '{"name":"alpha"}', turn: 1, step: 2 } },
    { type: 'tool/result', seq: 5, time: 50, data: { message: { role: 'tool', toolCallId: 'fail', isError: true, content: [{ type: 'text', text: '<skill_content name="alpha">' }] } } },
    { type: 'tool/call', seq: 6, time: 60, data: { callId: 'no-payload', name: 'skill', arguments: '{"name":"alpha"}', turn: 1, step: 3 } },
    { type: 'tool/result', seq: 7, time: 70, data: { message: { role: 'tool', toolCallId: 'no-payload', isError: false, content: [{ type: 'text', text: 'not a skill body' }] } } },
    { type: 'tool/call', seq: 8, time: 80, data: { callId: 'not-skill', name: 'read', arguments: '{"name":"alpha"}', turn: 1, step: 4 } },
    { type: 'tool/result', seq: 9, time: 90, data: { message: { role: 'tool', toolCallId: 'not-skill', isError: false, content: [{ type: 'text', text: '<skill_content name="alpha">' }] } } },
  ]
  const state = fold(events)
  const view = loadedSkillsView(state)
  assert.equal(view.totalSkills, 0)
  assert.equal(view.totalLoads, 0)
  assert.equal(state.pending.length, 0)
})

test('repeated tool loads aggregate into one row with latest target, in first-load order', () => {
  const events = []
  let seq = 100
  for (const [name, time, callId] of [['beta', 1000, 'b1'], ['alpha', 2000, 'a1'], ['beta', 3000, 'b2'], ['alpha', 4000, 'a2']]) {
    events.push({ type: 'tool/call', seq, time, data: { callId, name: 'skill', arguments: JSON.stringify({ name }), turn: 1, step: 1 } })
    events.push({ type: 'tool/result', seq: seq + 1, time: time + 1, data: { message: { role: 'tool', toolCallId: callId, isError: false, content: [{ type: 'text', text: `<skill_content name="${name}">…` }] } } })
    seq += 2
  }
  const view = loadedSkillsView(fold(events))
  assert.deepEqual(view.skills.map(skill => [skill.name, skill.count, skill.latestAt, skill.target.callId]), [
    ['beta', 2, 3001, 'b2'],
    ['alpha', 2, 4001, 'a2'],
  ])
})

test('explicit slash injection uses the logged source and is deduplicated by seq', () => {
  const injected = {
    type: 'user/message', seq: 50, time: 5000,
    data: {
      role: 'user', id: 'm1', content: [{ type: 'text', text: '<skill_content name="demo">…' }],
      source: { kind: 'skill-invocation', name: 'demo', form: 'instructions' },
    },
  }
  const state = fold([injected, injected])
  const view = loadedSkillsView(state)
  assert.deepEqual(view.skills.map(skill => [skill.name, skill.count, skill.target.kind, skill.target.seq]), [['demo', 1, 'injection', 50]])
})

test('validation rejects invalid persisted state and malformed views', () => {
  assert.throws(() => loadedSkillsStateSchema.parse({ version: 2, pending: [], records: [] }))
  assert.throws(() => loadedSkillsStateSchema.parse({ version: 1, pending: [], records: [{ kind: 'tool' }] }))
  assert.throws(() => loadedSkillsViewSchema.parse({ version: 1, totalSkills: 0, totalLoads: 0, skills: [{}] }))
})
