import test from 'node:test'
import assert from 'node:assert/strict'
import {
  generateSpec, parseAiSpec, ruleFallback, errorText,
  getStoredKey, setStoredKey, getStoredModel, setStoredModel,
  OPENROUTER_URL, DEFAULT_MODEL, SYSTEM_PROMPT
} from '../src/agent.js'
import { validateSpec } from '../src/spec.js'

const FULL_AI_JSON = JSON.stringify({
  name: 'AI 测试方案',
  type: 'shelf',
  bays: 3,
  levels: 4,
  bayWidth: 0.6,
  series: '2040',
  color: 'black',
  deck: 'rib',
  sidePanels: false,
  loadKg: 120
})

test('constants: OpenRouter URL, default model and system prompt', () => {
  assert.equal(OPENROUTER_URL, 'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(DEFAULT_MODEL, 'openai/gpt-4o-mini')
  assert.match(SYSTEM_PROMPT, /shelf.*rack.*display.*workbench/s)
  assert.match(SYSTEM_PROMPT, /0\.3.*1\.2/)
  assert.match(SYSTEM_PROMPT, /JSON object/i)
})

test('parseAiSpec accepts a complete valid model reply', () => {
  const { spec, error } = parseAiSpec(FULL_AI_JSON, '三层黑色置物架')
  assert.equal(error, undefined)
  assert.equal(spec.source, 'ai')
  assert.equal(spec.prompt, '三层黑色置物架')
  assert.equal(validateSpec(spec).ok, true)
  assert.equal(spec.type, 'shelf')
  assert.equal(spec.bays, 3)
  assert.equal(spec.levels, 4)
  assert.equal(spec.bayWidth, 0.6)
  assert.equal(spec.series, '2040')
  assert.equal(spec.color, 'black')
  assert.equal(spec.deck, 'rib')
  assert.equal(spec.sidePanels, false)
  assert.equal(spec.loadKg, 120)
  assert.match(spec.id, /^ai-\d+$/)
})

test('parseAiSpec strips markdown fences', () => {
  const { spec } = parseAiSpec('```json\n' + FULL_AI_JSON + '\n```', 'x')
  assert.equal(validateSpec(spec).ok, true)
  assert.equal(spec.type, 'shelf')
})

test('parseAiSpec completes missing fields from the rule fallback', () => {
  const partial = JSON.stringify({ type: 'rack', bays: 2 })
  const { spec, error } = parseAiSpec(partial, '仓库重型货架')
  assert.equal(error, undefined)
  assert.equal(validateSpec(spec).ok, true)
  assert.equal(spec.type, 'rack')
  assert.equal(spec.bays, 2)
  assert.equal(spec.source, 'ai')
})

test('parseAiSpec corrects illegal enum values instead of passing them through', () => {
  const bad = JSON.parse(FULL_AI_JSON)
  bad.series = '3030'
  bad.color = 'pink'
  bad.deck = 'glass'
  const { spec, error } = parseAiSpec(JSON.stringify(bad), '三层置物架')
  assert.equal(error, undefined)
  assert.equal(validateSpec(spec).ok, true)
  assert.notEqual(spec.series, '3030')
  assert.notEqual(spec.color, 'pink')
  assert.notEqual(spec.deck, 'glass')
  assert.ok(['2020', '2040'].includes(spec.series))
  assert.ok(['silver', 'black', 'champagne'].includes(spec.color))
  assert.ok(['rib', 'acrylic', 'none'].includes(spec.deck))
})

test('parseAiSpec rejects unparseable text', () => {
  assert.deepEqual(parseAiSpec('this is not json', 'x'), { error: 'BAD_JSON' })
  assert.deepEqual(parseAiSpec('', 'x'), { error: 'BAD_JSON' })
  assert.deepEqual(parseAiSpec('```json\n{broken\n```', 'x'), { error: 'BAD_JSON' })
})

test('parseAiSpec rejects an illegal type', () => {
  const badType = JSON.stringify({ ...JSON.parse(FULL_AI_JSON), type: 'table' })
  assert.deepEqual(parseAiSpec(badType, 'x'), { error: 'EMPTY' })
  assert.deepEqual(parseAiSpec(JSON.stringify({ bays: 2 }), 'x'), { error: 'EMPTY' })
})

test('parseAiSpec names the spec from the model name, else from the prompt', () => {
  const { spec } = parseAiSpec(FULL_AI_JSON, '三层黑色置物架')
  assert.equal(spec.name, 'AI 测试方案')
  const noName = JSON.stringify({ ...JSON.parse(FULL_AI_JSON), name: undefined })
  const unnamed = parseAiSpec(noName, '三层黑色置物架放书').spec
  assert.equal(unnamed.name, 'AI · 三层黑色置物架放书')
})

test('ruleFallback always validates and is labelled rule', () => {
  for (const prompt of ['三层黑色置物架', '仓库重型货架', '展会亚克力展架', '工作台', '']) {
    const spec = ruleFallback(prompt)
    assert.equal(validateSpec(spec).ok, true)
    assert.equal(spec.source, 'rule')
    assert.equal(typeof spec.name, 'string')
    assert.ok(spec.name.length > 0)
  }
})

test('storage accessors do not throw in node (no localStorage)', () => {
  assert.equal(getStoredKey(), '')
  assert.equal(getStoredModel(), DEFAULT_MODEL)
  assert.doesNotThrow(() => setStoredKey('sk-x'))
  assert.doesNotThrow(() => setStoredModel('openai/gpt-4o-mini'))
  assert.equal(getStoredKey(), '')
  assert.equal(getStoredModel(), DEFAULT_MODEL)
})

test('generateSpec without a key never calls fetch and returns a rule fallback', async () => {
  let called = false
  const result = await generateSpec('三层置物架', { key: '', fetchFn: () => { called = true; throw new Error('must not fetch') } })
  assert.equal(called, false)
  assert.equal(result.ok, false)
  assert.equal(result.error, 'NO_KEY')
  assert.equal(validateSpec(result.fallback).ok, true)
  assert.equal(result.fallback.source, 'rule')
})

test('generateSpec returns the AI spec on a good model reply', async () => {
  let seenUrl
  let seenOpts
  const fetchOk = async (url, opts) => {
    seenUrl = url
    seenOpts = opts
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: FULL_AI_JSON } }] })
    }
  }
  const result = await generateSpec('三层黑色置物架', { key: 'sk-test', fetchFn: fetchOk })
  assert.equal(result.ok, true)
  assert.equal(result.scheme, undefined)
  assert.equal(result.spec.source, 'ai')
  assert.equal(validateSpec(result.spec).ok, true)
  assert.equal(seenUrl, OPENROUTER_URL)
  assert.equal(seenOpts.method, 'POST')
  assert.equal(seenOpts.headers['Content-Type'], 'application/json')
  assert.equal(seenOpts.headers.Authorization, 'Bearer sk-test')
  assert.equal(seenOpts.headers['X-Title'], 'mekit-ai')
  const body = JSON.parse(seenOpts.body)
  assert.equal(body.model, DEFAULT_MODEL)
  assert.equal(body.response_format.type, 'json_object')
  assert.equal(body.temperature, 0.7)
  assert.deepEqual(body.messages, [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: '三层黑色置物架' }
  ])
})

test('generateSpec falls back to rules on garbage model output', async () => {
  const fetchGarbage = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: 'lol nope' } }] })
  })
  const result = await generateSpec('三层置物架', { key: 'sk-test', fetchFn: fetchGarbage })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'BAD_JSON')
  assert.equal(validateSpec(result.fallback).ok, true)
  assert.equal(result.fallback.source, 'rule')
})

test('generateSpec falls back on network failure and on HTTP errors', async () => {
  const offline = await generateSpec('三层置物架', {
    key: 'sk-test',
    fetchFn: async () => { throw new TypeError('fetch failed') }
  })
  assert.equal(offline.error, 'OFFLINE')
  assert.equal(validateSpec(offline.fallback).ok, true)

  const denied = await generateSpec('三层置物架', {
    key: 'sk-test',
    fetchFn: async () => ({ ok: false, status: 401 })
  })
  assert.equal(denied.error, 'HTTP_401')
  assert.equal(validateSpec(denied.fallback).ok, true)
})

test('generateSpec falls back on empty model content', async () => {
  const fetchEmpty = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: '' } }] })
  })
  const result = await generateSpec('三层置物架', { key: 'sk-test', fetchFn: fetchEmpty })
  assert.equal(result.error, 'BAD_JSON')
  assert.equal(validateSpec(result.fallback).ok, true)
})

test('generateSpec times out on a hanging request', async () => {
  const hanging = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => {
      const err = new Error('aborted')
      err.name = 'AbortError'
      reject(err)
    })
  })
  const result = await generateSpec('三层置物架', { key: 'sk-test', fetchFn: hanging, timeoutMs: 20 })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'TIMEOUT')
  assert.equal(validateSpec(result.fallback).ok, true)
})

test('errorText covers every failure code', () => {
  for (const code of ['NO_KEY', 'OFFLINE', 'TIMEOUT', 'BAD_JSON', 'EMPTY', 'HTTP_401', 'HTTP_429']) {
    assert.equal(typeof errorText(code), 'string')
    assert.ok(errorText(code).length > 0)
    assert.match(errorText(code), /已用规则方案兜底/)
  }
  assert.match(errorText('HTTP_401'), /HTTP 401/)
  assert.match(errorText('HTTP_429'), /HTTP 429/)
  assert.match(errorText('SOMETHING_ELSE'), /已用规则方案兜底/)
})

