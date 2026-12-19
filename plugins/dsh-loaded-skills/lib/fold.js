/**
 * Pure session-log fold for the Loaded skills section.
 *
 * State and the client-visible view are plain JSON. The projection records
 * only committed load evidence:
 *   1. a `skill` tool call whose `tool/result` is not an error and returns
 *      the `<skill_content>` payload; or
 *   2. an inline `user/message` whose source is `skill-invocation` (the
 *      explicit `/name` path, which never calls the `skill` tool).
 *
 * The available-skill catalog reminders and ordinary user mentions never
 * match these rules.
 */

export const LOADED_SKILLS_KEY = 'loadedSkillHistory'
export const LOADED_SKILLS_STATE_VERSION = 1

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeSkillName(value) {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/^\/+/, '').trim()
}

function nameFromArguments(raw) {
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return ''
    }
  }
  return isObject(parsed) ? normalizeSkillName(parsed.name) : ''
}

function contentText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (isObject(block) && block.type === 'text' && typeof block.text === 'string') {
      text += block.text
    }
  }
  return text
}

function isSuccessfulSkillPayload(text) {
  return /<skill_content\b[^>]*\bname="[^"]+"/.test(text)
}

function targetOf(record) {
  if (record.kind === 'tool') {
    return {
      kind: 'tool',
      callId: record.callId,
      seq: record.callSeq,
      resultSeq: record.seq,
      loadedAt: record.loadedAt,
    }
  }
  return { kind: 'injection', seq: record.seq, loadedAt: record.loadedAt }
}

function aggregate(records) {
  const groups = new Map()
  for (const record of records) {
    let group = groups.get(record.skill)
    if (group === undefined) {
      group = {
        name: record.skill,
        count: 0,
        firstAt: record.loadedAt,
        latestAt: record.loadedAt,
        firstSeq: record.seq,
        latestSeq: record.seq,
        target: targetOf(record),
        // Display order: tool-loaded skills follow their first tool call;
        // injection-only skills keep their first-load position afterwards.
        toolFirstSeq: record.kind === 'tool' ? record.seq : undefined,
      }
      groups.set(record.skill, group)
    }
    if (record.kind === 'tool' && group.toolFirstSeq === undefined) group.toolFirstSeq = record.seq
    group.count += 1
    if (record.seq >= group.latestSeq) {
      group.latestSeq = record.seq
      group.latestAt = record.loadedAt
      group.target = targetOf(record)
    }
  }
  return [...groups.values()]
    .sort((left, right) => {
      const leftKey = left.toolFirstSeq === undefined ? Number.MAX_SAFE_INTEGER : left.toolFirstSeq
      const rightKey = right.toolFirstSeq === undefined ? Number.MAX_SAFE_INTEGER : right.toolFirstSeq
      return leftKey - rightKey || left.firstSeq - right.firstSeq
    })
    .map(({ toolFirstSeq: _toolFirstSeq, ...skill }) => skill)
}

// A pending tool call changes state but not the client view. Reuse one view
// object for the unchanged records array so publication stays identity-stable.
const viewCache = new WeakMap()

export function initialLoadedSkillsState() {
  return { version: 1, pending: [], records: [] }
}

/**
 * Pure synchronous fold. Returns the same state reference for unrelated
 * events, as required by the session-projection contract.
 */
export function applyLoadedSkillsEvent(state, event) {
  if (!isObject(event)) return state

  if (event.type === 'tool/call') {
    const data = event.data
    if (!isObject(data) || data.name !== 'skill' || typeof data.callId !== 'string') return state
    const skill = nameFromArguments(data.arguments)
    if (skill === '') return state
    if (state.pending.some(p => p.callId === data.callId)) return state
    if (state.records.some(r => r.kind === 'tool' && r.callId === data.callId)) return state
    const pending = {
      callId: data.callId,
      skill,
      seq: event.seq,
      time: event.time,
      ...(Number.isSafeInteger(data.turn) ? { turn: data.turn } : {}),
      ...(Number.isSafeInteger(data.step) ? { step: data.step } : {}),
    }
    return { version: state.version, pending: [...state.pending, pending], records: state.records }
  }

  if (event.type === 'tool/result') {
    const message = isObject(event.data) ? event.data.message : undefined
    if (!isObject(message)) return state
    const callId = typeof message.toolCallId === 'string'
      ? message.toolCallId
      : isObject(message.source) ? message.source.callId : undefined
    if (typeof callId !== 'string' || callId === '') return state
    const index = state.pending.findIndex(p => p.callId === callId)
    if (index < 0) return state
    const pending = state.pending[index]
    const remaining = state.pending.filter((_, i) => i !== index)
    const settled = { version: state.version, pending: remaining, records: state.records }
    if (message.isError === true) return settled
    if (!isSuccessfulSkillPayload(contentText(message.content))) return settled
    if (state.records.some(r => r.kind === 'tool' && r.callId === callId)) return settled
    const record = {
      id: `tool:${callId}`,
      kind: 'tool',
      skill: pending.skill,
      seq: event.seq,
      callSeq: pending.seq,
      callId,
      time: pending.time,
      loadedAt: event.time,
      ...(pending.turn === undefined ? {} : { turn: pending.turn }),
      ...(pending.step === undefined ? {} : { step: pending.step }),
    }
    return { version: state.version, pending: remaining, records: [...state.records, record] }
  }

  if (event.type === 'user/message') {
    const data = event.data
    const source = isObject(data) ? data.source : undefined
    if (!isObject(source) || source.kind !== 'skill-invocation') return state
    const skill = normalizeSkillName(source.name)
    if (skill === '') return state
    if (state.records.some(r => r.kind === 'injection' && r.seq === event.seq)) return state
    const record = {
      id: `inject:${event.seq}`,
      kind: 'injection',
      skill,
      seq: event.seq,
      callSeq: event.seq,
      time: event.time,
      loadedAt: event.time,
    }
    return { version: state.version, pending: state.pending, records: [...state.records, record] }
  }

  return state
}

/**
 * Client view: tool-loaded skills in first-tool-call order, followed by
 * injection-only skills in first-load order. Each skill is aggregated with a
 * target for its latest committed load.
 */
export function loadedSkillsView(state) {
  const cached = viewCache.get(state.records)
  if (cached !== undefined) return cached
  const skills = aggregate(state.records)
  const view = {
    version: 1,
    totalSkills: skills.length,
    totalLoads: state.records.length,
    skills,
  }
  viewCache.set(state.records, view)
  return view
}

function fail(path, expectation) {
  throw new TypeError(`loadedSkillHistory: ${path} ${expectation}`)
}

function requireString(value, path) {
  if (typeof value !== 'string' || value === '') fail(path, 'must be a non-empty string')
}

function requireNumber(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'must be a finite number')
}

function requireSeq(value, path) {
  if (!Number.isSafeInteger(value) || value < 0) fail(path, 'must be a non-negative integer')
}

export function validateLoadedSkillsState(value) {
  if (!isObject(value) || value.version !== 1) fail('state', 'must be version 1')
  if (!Array.isArray(value.pending) || !Array.isArray(value.records)) fail('state', 'must carry pending and records arrays')
  for (const [index, pending] of value.pending.entries()) {
    const path = `pending[${index}]`
    if (!isObject(pending)) fail(path, 'must be an object')
    requireString(pending.callId, `${path}.callId`)
    requireString(pending.skill, `${path}.skill`)
    requireSeq(pending.seq, `${path}.seq`)
    requireNumber(pending.time, `${path}.time`)
  }
  for (const [index, record] of value.records.entries()) {
    const path = `records[${index}]`
    if (!isObject(record)) fail(path, 'must be an object')
    requireString(record.id, `${path}.id`)
    requireString(record.skill, `${path}.skill`)
    if (record.kind !== 'tool' && record.kind !== 'injection') fail(`${path}.kind`, 'must be tool or injection')
    requireSeq(record.seq, `${path}.seq`)
    requireSeq(record.callSeq, `${path}.callSeq`)
    requireNumber(record.time, `${path}.time`)
    requireNumber(record.loadedAt, `${path}.loadedAt`)
    if (record.kind === 'tool') requireString(record.callId, `${path}.callId`)
  }
  return value
}

export function validateLoadedSkillsView(value) {
  if (!isObject(value) || value.version !== 1) fail('view', 'must be version 1')
  requireNumber(value.totalSkills, 'totalSkills')
  requireNumber(value.totalLoads, 'totalLoads')
  if (!Array.isArray(value.skills)) fail('skills', 'must be an array')
  for (const [index, skill] of value.skills.entries()) {
    const path = `skills[${index}]`
    if (!isObject(skill)) fail(path, 'must be an object')
    requireString(skill.name, `${path}.name`)
    requireNumber(skill.count, `${path}.count`)
    for (const field of ['firstAt', 'latestAt', 'firstSeq', 'latestSeq']) requireNumber(skill[field], `${path}.${field}`)
    if (!isObject(skill.target)) fail(`${path}.target`, 'must be an object')
    requireNumber(skill.target.loadedAt, `${path}.target.loadedAt`)
    requireSeq(skill.target.seq, `${path}.target.seq`)
    if (skill.target.kind === 'tool') {
      requireString(skill.target.callId, `${path}.target.callId`)
      requireSeq(skill.target.resultSeq, `${path}.target.resultSeq`)
    } else if (skill.target.kind !== 'injection') {
      fail(`${path}.target.kind`, 'must be tool or injection')
    }
  }
  return value
}

export const loadedSkillsStateSchema = Object.freeze({ parse: validateLoadedSkillsState })
export const loadedSkillsViewSchema = Object.freeze({ parse: validateLoadedSkillsView })

export const loadedSkillsProjection = Object.freeze({
  key: LOADED_SKILLS_KEY,
  stateVersion: LOADED_SKILLS_STATE_VERSION,
  stateSchema: loadedSkillsStateSchema,
  init: () => initialLoadedSkillsState(),
  apply: applyLoadedSkillsEvent,
  wire: Object.freeze({
    viewSchema: loadedSkillsViewSchema,
    view: loadedSkillsView,
  }),
})
