import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePrompt, PRESET_PROMPTS, applyRefine } from '../src/rules.js'
import { normalizeSpec } from '../src/spec.js'

test('PRESET_PROMPTS has exactly 4 prompts', () => {
  assert.equal(PRESET_PROMPTS.length, 4)
  assert.equal(PRESET_PROMPTS[0], '咖啡馆靠墙书架，3 米宽，高 2 米，放书和绿植，黑色')
  assert.equal(PRESET_PROMPTS[1], '仓库储物架，4 米宽，每层承重 200 公斤，要结实')
  assert.equal(PRESET_PROMPTS[2], '展会用的展架，2 米宽，亚克力层板')
  assert.equal(PRESET_PROMPTS[3], '家用书架，放在书房，1.8 米宽，银色')
})

test('preset prompts parse to expected types', () => {
  const types = PRESET_PROMPTS.map((p) => parsePrompt(p).type)
  assert.deepEqual(types, ['shelf', 'rack', 'display', 'shelf'])
  for (const p of PRESET_PROMPTS) {
    assert.equal(parsePrompt(p).source, 'rule')
  }
})

test('preset 1: cafe shelf, black, 3m wide, 2m high', () => {
  const s = parsePrompt(PRESET_PROMPTS[0])
  assert.equal(s.color, 'black')
  assert.equal(s.bays, 5)
  assert.equal(s.bayWidth, 0.6)
  assert.equal(s.levels, 4) // 高 2 米 -> round((2 - 0.05) / 0.45) = 4
})

test('preset 2: warehouse rack, 4m wide, 200kg load', () => {
  const s = parsePrompt(PRESET_PROMPTS[1])
  // 200kg 要求 > 1.0m 跨的估算承重 55kg，规则收窄跨宽：6 跨 × 0.67m，估算承重约 120kg（仍低于要求，如实显示）
  assert.equal(s.bays, 6)
  assert.equal(s.bayWidth, 0.67)
  assert.equal(s.loadKg, 200)
  assert.equal(s.sidePanels, false)
})

test('load requirement narrows spans for rack/shelf, leaves others alone', () => {
  const rack = parsePrompt('仓库货架，4 米宽，每层承重 200 公斤')
  assert.equal(rack.bays, 6)
  assert.equal(rack.bayWidth, 0.67)
  const light = parsePrompt('书架，宽 2.4 米，每层 120 公斤')
  assert.equal(light.bayWidth, 0.6) // 0.6m 跨估算承重 150kg，已够 120kg，不动
  const bench = parsePrompt('工作台 2 米长')
  assert.equal(bench.bays, 2)
  assert.equal(bench.bayWidth, 1) // 工作台不参与承重收窄
})

test('preset 3: display, 2m wide, acrylic deck', () => {
  const s = parsePrompt(PRESET_PROMPTS[2])
  assert.equal(s.deck, 'acrylic')
  assert.equal(s.bays, 4)
  assert.equal(s.bayWidth, 0.5)
  assert.equal(s.color, 'black')
})

test('preset 4: home shelf, 1.8m wide, silver', () => {
  const s = parsePrompt(PRESET_PROMPTS[3])
  assert.equal(s.color, 'silver')
  assert.equal(s.bays, 3)
  assert.equal(s.bayWidth, 0.6)
})

test('number parsing: width / height / levels / bays / load', () => {
  const s = parsePrompt('书架 5 层，3 跨，宽 2.4 米，高 1.8 米，每层 120 公斤')
  assert.equal(s.levels, 5)
  assert.equal(s.bays, 3)
  assert.equal(s.loadKg, 120)
  assert.equal(s.bayWidth, 0.6) // 宽 2.4 米先算出 4 跨 × 0.6，3 跨覆盖跨数、保留单跨宽
  const cm = parsePrompt('书架，宽 180 厘米')
  assert.equal(cm.bays, 3)
  assert.equal(cm.bayWidth, 0.6)
  const wb = parsePrompt('工作台 2 米长')
  assert.equal(wb.type, 'workbench')
  assert.equal(wb.bays, 2)
  assert.equal(wb.bayWidth, 1)
})

test('cheap keywords downgrade series and drop side panels', () => {
  const s = parsePrompt('便宜点的书架，要省钱')
  assert.equal(s.series, '2020')
  assert.equal(s.deck, 'rib')
  assert.equal(s.sidePanels, false)
  const noDeck = parsePrompt('书架，无层板')
  assert.equal(noDeck.deck, 'none')
})

test('applyRefine higher', () => {
  const base = normalizeSpec({ type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57 })
  const { spec, changes } = applyRefine(base, '再高一点')
  assert.equal(spec.levels, 5)
  assert.equal(changes.length, 1)
  assert.equal(changes[0], '层数 4 → 5，高度 1.85m → 2.30m')
})

test('applyRefine cheaper', () => {
  const base = normalizeSpec({ type: 'display', series: '2040', deck: 'acrylic', sidePanels: true })
  const { spec, changes } = applyRefine(base, '便宜一点')
  assert.equal(spec.series, '2020')
  assert.equal(spec.deck, 'rib')
  assert.equal(spec.sidePanels, false)
  assert.equal(changes.length, 3)
})

test('applyRefine sturdier keeps total width', () => {
  const base = normalizeSpec({ type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57, series: '2020', deck: 'none' })
  const { spec, changes } = applyRefine(base, '要结实一点')
  assert.equal(spec.series, '2040')
  assert.equal(spec.bays, 4)
  assert.equal(spec.bayWidth, 0.43) // 1.71 / 4 = 0.4275 -> 0.43
  assert.equal(spec.deck, 'rib')
  assert.ok(changes.some((c) => c.startsWith('跨数 3 → 4')))
})

test('applyRefine clamps levels and bays to 1..6', () => {
  const top = normalizeSpec({ levels: 6, bays: 6 })
  assert.deepEqual(applyRefine(top, '再高一点再宽一点').changes, [])
  const bottom = normalizeSpec({ levels: 1, bays: 1 })
  assert.deepEqual(applyRefine(bottom, '矮一点窄一点').changes, [])
})

test('applyRefine with no matching direction leaves spec unchanged', () => {
  const base = normalizeSpec({ type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57 })
  const { spec, changes } = applyRefine(base, '你好')
  assert.deepEqual(changes, [])
  assert.deepEqual(spec, base)
})

