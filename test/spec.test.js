import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeSpec, validateSpec, completeSpec, dims, specToEngineConfig,
  STRUCTURE_TYPES, SERIES_LIST, COLOR_LIST, DECK_LIST
} from '../src/spec.js'

test('spec constants match the shared contract', () => {
  assert.deepEqual(STRUCTURE_TYPES, { shelf: '置物架', rack: '仓储货架', display: '展架', workbench: '工作台' })
  assert.deepEqual(SERIES_LIST, ['2020', '2040'])
  assert.deepEqual(COLOR_LIST, ['silver', 'black', 'champagne'])
  assert.deepEqual(DECK_LIST, ['rib', 'acrylic', 'none'])
})

test('normalize clamps out-of-range values', () => {
  const s = normalizeSpec({ bays: 99, levels: 0, bayWidth: 5, loadKg: 999 })
  assert.equal(s.bays, 6)
  assert.equal(s.levels, 1)
  assert.equal(s.bayWidth, 1.2)
  assert.equal(s.loadKg, 500)
  const low = normalizeSpec({ bays: -2, levels: -1, bayWidth: 0.1, loadKg: 1 })
  assert.equal(low.bays, 1)
  assert.equal(low.levels, 1)
  assert.equal(low.bayWidth, 0.3)
  assert.equal(low.loadKg, 10)
})

test('normalize falls back for illegal enums', () => {
  const s = normalizeSpec({ type: 'nope', series: '3030', color: 'red', deck: 'wood' })
  assert.equal(s.type, 'shelf')
  assert.equal(s.series, '2040')
  assert.equal(s.color, 'silver')
  assert.equal(s.deck, 'rib')
  assert.equal(s.name, '置物架')
})

test('normalize fills defaults', () => {
  const s = normalizeSpec({})
  assert.equal(s.type, 'shelf')
  assert.equal(s.bays, 3)
  assert.equal(s.levels, 4)
  assert.equal(s.bayWidth, 0.57)
  assert.equal(s.series, '2040')
  assert.equal(s.color, 'silver')
  assert.equal(s.deck, 'rib')
  assert.equal(s.sidePanels, true)
  assert.equal(s.loadKg, 80)
  assert.equal(s.source, 'rule')
  assert.equal(s.name, '置物架')
  assert.ok(s.id.startsWith('rule-'))
  assert.equal(normalizeSpec(null).type, 'shelf')
})

test('validate detects missing and illegal fields', () => {
  const empty = validateSpec({})
  assert.equal(empty.ok, false)
  assert.ok(empty.missing.includes('type'))
  assert.ok(empty.missing.includes('bays'))
  assert.ok(empty.missing.includes('bayWidth'))
  assert.ok(empty.missing.includes('loadKg'))

  const valid = validateSpec({
    type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57, series: '2040',
    color: 'silver', deck: 'rib', sidePanels: true, loadKg: 80
  })
  assert.deepEqual(valid, { ok: true, missing: [] })

  const bad = validateSpec({
    type: 'shelf', bays: 99, levels: 4, bayWidth: 0.57, series: '2040',
    color: 'silver', deck: 'rib', sidePanels: true, loadKg: 80
  })
  assert.equal(bad.ok, false)
  assert.deepEqual(bad.missing, ['bays'])

  assert.deepEqual(validateSpec(null), { ok: false, missing: ['<not an object>'] })
  assert.deepEqual(validateSpec('shelf'), { ok: false, missing: ['<not an object>'] })
})

test('completeSpec overrides only per-field valid values', () => {
  const fallback = { type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57, series: '2040', color: 'silver', deck: 'rib', sidePanels: true, loadKg: 80, name: '书架', id: 'x-1', source: 'ai' }
  const out = completeSpec({ bays: 99, levels: 2, color: 'black' }, fallback)
  assert.equal(out.bays, 3) // 99 非法，不覆盖
  assert.equal(out.levels, 2)
  assert.equal(out.color, 'black')
  assert.equal(out.name, '书架')
  assert.equal(out.id, 'x-1')
  assert.equal(completeSpec(null, fallback).bays, 3)
})

test('dims arithmetic', () => {
  assert.deepEqual(dims({ bays: 3, levels: 4, bayWidth: 0.57 }), { width: 1.71, height: 1.85, depth: 0.4 })
  assert.deepEqual(dims({ bays: 1, levels: 1, bayWidth: 1.2 }), { width: 1.2, height: 0.5, depth: 0.4 })
})

test('specToEngineConfig workbench top-deck rule', () => {
  const wb = specToEngineConfig({ type: 'workbench', levels: 2, deck: 'rib' })
  assert.deepEqual(wb.decks, ['none', 'rib'])
  assert.equal(wb.backs, null)
  assert.equal(wb.props, false)
  const wbNone = specToEngineConfig({ type: 'workbench', levels: 3, deck: 'none' })
  assert.deepEqual(wbNone.decks, ['none', 'none', 'acrylic'])
  const shelf = specToEngineConfig({ type: 'shelf', levels: 3, bays: 2, bayWidth: 0.6, deck: 'acrylic' })
  assert.deepEqual(shelf.decks, ['acrylic', 'acrylic', 'acrylic'])
  assert.deepEqual(shelf.bayWidths, [0.6, 0.6])
})

