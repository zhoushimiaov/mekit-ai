import test from 'node:test'
import assert from 'node:assert/strict'
import { buildBom, computeQuantities, bomToText, estimateCapacityKg, bayWidthForLoad } from '../src/bom.js'
import { normalizeConfig } from '../src/alu/product.js'
import { specToEngineConfig } from '../src/spec.js'

const SHELF = {
  type: 'shelf', bays: 3, levels: 4, bayWidth: 0.57,
  series: '2040', color: 'silver', deck: 'rib', sidePanels: true, loadKg: 80,
  name: '客厅书架', id: 'test-shelf', source: 'rule'
}

test('computeQuantities matches the buildShelf assembly counts', () => {
  const cfg = normalizeConfig(specToEngineConfig(SHELF))
  const q = computeQuantities(cfg)
  assert.equal(q.nPosts, 8)
  assert.equal(q.nBeamRows, 5)
  assert.equal(q.railRows.length, 15) // 4 层有板 × 3 跨 + 顶行 3 跨
  assert.equal(q.nSideBeams, 20)
  assert.equal(q.sideLen, 0.36)
  assert.equal(q.stripLen, 0.45)
  assert.equal(q.paneDepth, 0.36)
  assert.equal(q.nNodes, 80) // 4 × 5 + 4 × 15
  assert.equal(q.nBrk, 16) // 4 × 4 层 rib
  assert.ok(q.stripRows.length > 0)
  assert.equal(q.paneCells.length, 0)
  assert.ok(q.panelRows.length > 0)
})

test('buildBom: positive finite weight, positive price, non-empty cut list', () => {
  const bom = buildBom(SHELF)
  assert.ok(Number.isFinite(bom.stats.weightKg) && bom.stats.weightKg > 0)
  assert.ok(bom.priceYuan > 0)
  assert.ok(Array.isArray(bom.stats.cutList) && bom.stats.cutList.length > 0)
  assert.ok(bom.stats.partCount > 0)
  assert.ok(bom.postM > 0 && bom.beamM > 0)
  assert.ok(Math.abs(bom.postM + bom.beamM - bom.stats.profileLengthM) < 0.01)
  assert.ok(bom.priceLines.length > 0)
  assert.ok(bom.priceLines.every((l) => typeof l.label === 'string' && l.amount > 0))
  assert.equal(bom.spec.name, '客厅书架')
})

test('buildBom is deterministic', () => {
  const a = buildBom(SHELF)
  const b = buildBom(SHELF)
  assert.equal(a.priceYuan, b.priceYuan)
  assert.deepEqual(a.priceLines, b.priceLines)
  assert.equal(a.stats.weightKg, b.stats.weightKg)
  assert.equal(a.bomText, b.bomText)
})

test('capacityKg grows as bayWidth shrinks, and 2040 beats 2020', () => {
  const wide = estimateCapacityKg({ ...SHELF, bayWidth: 1.0 })
  const narrow = estimateCapacityKg({ ...SHELF, bayWidth: 0.57 })
  assert.ok(narrow > wide)
  const s2020 = estimateCapacityKg({ ...SHELF, series: '2020', bayWidth: 0.57 })
  const s2040 = estimateCapacityKg({ ...SHELF, series: '2040', bayWidth: 0.57 })
  assert.ok(s2040 > s2020)
  assert.equal(estimateCapacityKg({ ...SHELF, series: '2040', bayWidth: 0.6 }), 150)
  assert.equal(estimateCapacityKg({ ...SHELF, series: '2020', bayWidth: 0.6 }), 80)
  assert.ok(estimateCapacityKg({ ...SHELF, bayWidth: 0.3 }) <= 400)
})

test('buildBom with acrylic deck prices panes and clips', () => {
  const bom = buildBom({ ...SHELF, deck: 'acrylic', name: '亚克力展架' })
  assert.ok(bom.stats.panes.length > 0)
  assert.ok(bom.priceLines.some((l) => l.label.includes('亚克力')))
  assert.ok(bom.stats.hardware.some((h) => h.name.includes('卡扣')))
})

test('bomToText contains reference-price note and scheme name', () => {
  const bom = buildBom(SHELF)
  const text = bomToText(bom)
  assert.ok(text.includes('客厅书架'))
  assert.ok(text.includes('置物架'))
  assert.ok(text.includes('宽 1.71m × 高 1.85m × 深 0.40m'))
  assert.ok(text.includes('总重量'))
  assert.ok(text.includes('零件总数'))
  assert.ok(text.includes('参考估价'))
  assert.ok(text.includes('参考估价，不是真实报价'))
  assert.ok(text.includes('¥'))
  assert.ok(text.includes('估算承重（参考）'))
  assert.ok(text.includes('算料单'))
  assert.ok(text.includes('2020 立柱'))
  assert.ok(text.includes('五金'))
  assert.ok(text.includes('压铸角件'))
  assert.equal(bom.bomText, text)
})

test('bayWidthForLoad inverts estimateCapacityKg', () => {
  assert.equal(bayWidthForLoad(150, '2040'), 0.6)
  assert.equal(bayWidthForLoad(200, '2040'), 0.52)
  assert.equal(bayWidthForLoad(80, '2020'), 0.6)
  // 达到该跨宽后估算承重不低于要求
  assert.ok(estimateCapacityKg({ series: '2040', bayWidth: bayWidthForLoad(200, '2040') }) >= 200)
  assert.equal(bayWidthForLoad(10, '2040'), 1.2) // 要求很低时不收窄到 1.2 以上
})

