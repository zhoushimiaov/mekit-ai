// 算料 + 估价 + 承重估算 + 文本料单。纯 JS。
// 数量按 buildShelf 的装配逻辑纯算；统计走 computeShelfStats（纯函数）。
import { normalizeSpec, specToEngineConfig, dims, STRUCTURE_TYPES } from './spec.js'
import { computeShelfStats } from './alu/buildShelf.js'
import { normalizeConfig } from './alu/product.js'

// 参考估价常量（元）：不是真实报价，仅供参考。
export const PRICE_RATES = {
  profile2020PerM: 18, // 2020 型材，每米
  profile2040PerM: 28, // 2040 型材，每米
  deckStripPerM: 12, // 型材层板条，每米
  sideStripPerM: 8, // 侧板条，每米
  acrylicPerM2: 180, // 磨砂亚克力，每平方米
  corner: 12, // 压铸角件，个
  bolt: 2, // M8×12 T 螺栓 + 螺母，个
  bracket: 15, // 悬挑托架，个
  foot: 8, // 可调支脚，个
  acrylicClip: 1.5 // 亚克力支撑卡扣，个
}

// 按 buildShelf 的装配逻辑纯算数量。cfg 为 normalizeConfig 后的引擎配置。
export function computeQuantities(cfg) {
  const bays = cfg.bays
  const levels = cfg.levels
  const bayWidths = Array.isArray(cfg.bayWidths) ? cfg.bayWidths : Array(bays).fill(0.57)
  const decks = Array.isArray(cfg.decks) ? cfg.decks : Array(levels).fill('rib')
  const backs = Array.isArray(cfg.backs) ? cfg.backs : Array(levels).fill('panel')
  const sidePanels = cfg.sidePanels !== false

  const nPosts = (bays + 1) * 2
  const nBeamRows = levels + 1

  // 前支撑梁：有层板的层每跨一条，再加顶行每跨一条。[0, bayWidth]
  const railRows = []
  for (let k = 0; k < levels; k++) {
    if (decks[k] === 'none') continue
    for (const w of bayWidths) railRows.push([0, w])
  }
  for (const w of bayWidths) railRows.push([0, w])

  const nSideBeams = (bays + 1) * nBeamRows
  const sideLen = 0.36

  const stripRows = []
  const stripLen = 0.45
  const panelRows = []
  const paneCells = []
  const paneDepth = 0.36
  for (let k = 0; k < levels; k++) {
    for (const w of bayWidths) {
      const n = Math.max(4, Math.floor((w - 0.03) / 0.028))
      if (decks[k] === 'rib') {
        for (let r = 0; r < n; r++) stripRows.push([0, 0])
      } else if (decks[k] === 'acrylic') {
        paneCells.push([0, 0, w - 0.012])
      }
      if (sidePanels && backs[k] !== 'none') {
        for (let r = 0; r < n; r++) panelRows.push([0, 0])
      }
    }
  }

  const ribLevels = decks.filter((d) => d === 'rib').length
  const nNodes = (bays + 1) * (levels + 1) + (bays + 1) * railRows.length
  const nBrk = (bays + 1) * ribLevels

  return { nPosts, nBeamRows, railRows, nSideBeams, sideLen, stripRows, stripLen, panelRows, paneCells, paneDepth, nNodes, nBrk }
}

// 达到 loadKg 承重要求所需的单跨宽（米），钳制 0.3..1.2。
// 与 estimateCapacityKg 同一模型：2040 在 0.6m 跨时 150kg、2020 在 0.6m 跨时 80kg。
export function bayWidthForLoad(loadKg, series = '2040') {
  const base = series === '2040' ? 150 : 80
  return +Math.min(1.2, Math.max(0.3, 0.6 * Math.sqrt(base / Math.max(10, loadKg)))).toFixed(2)
}

// 估算承重（参考）：2040 在 0.6m 跨时 150kg、2020 在 0.6m 跨时 80kg，
// 按 (0.6 / bayWidth)^2 缩放，钳制 10..400，四舍五入到 5。
export function estimateCapacityKg(spec) {
  const s = normalizeSpec(spec)
  const base = s.series === '2040' ? 150 : 80
  const v = base * Math.pow(0.6 / s.bayWidth, 2)
  const clamped = Math.min(400, Math.max(10, v))
  return Math.min(400, Math.max(10, Math.round(clamped / 5) * 5))
}

export function buildBom(spec) {
  const s = normalizeSpec(spec)
  const config = normalizeConfig(specToEngineConfig(s))
  const quantities = computeQuantities(config)
  const stats = computeShelfStats(config, quantities)

  const H = config.levels * 0.45 + 0.05
  const postM = +(quantities.nPosts * H).toFixed(3) // 2020 立柱总长
  const beamM = +(stats.profileLengthM - postM).toFixed(3)

  const priceLines = []
  for (const c of stats.cutList) {
    const totalLen = c.len * c.qty
    let rate = null
    if (c.spec.startsWith('2020')) rate = PRICE_RATES.profile2020PerM
    else if (c.spec.startsWith('2040')) rate = PRICE_RATES.profile2040PerM
    else if (c.spec === '型材层板条') rate = PRICE_RATES.deckStripPerM
    else if (c.spec === '侧板条') rate = PRICE_RATES.sideStripPerM
    if (rate === null) continue
    priceLines.push({
      label: `${c.spec} ${c.section} ${c.len.toFixed(3)}m × ${c.qty}`,
      amount: +(totalLen * rate).toFixed(2)
    })
  }
  for (const p of stats.panes) {
    priceLines.push({
      label: `${p.label} ${p.areaM2.toFixed(3)}㎡`,
      amount: +(p.areaM2 * PRICE_RATES.acrylicPerM2).toFixed(2)
    })
  }
  const hwRates = [
    [/压铸角件/, PRICE_RATES.corner],
    [/螺栓/, PRICE_RATES.bolt],
    [/托架/, PRICE_RATES.bracket],
    [/支脚/, PRICE_RATES.foot],
    [/卡扣/, PRICE_RATES.acrylicClip]
  ]
  for (const h of stats.hardware) {
    const hit = hwRates.find(([re]) => re.test(h.name))
    if (!hit) continue
    priceLines.push({ label: `${h.name} × ${h.qty}`, amount: +(h.qty * hit[1]).toFixed(2) })
  }
  const priceYuan = Math.round(priceLines.reduce((a, l) => a + l.amount, 0))
  const capacityKg = estimateCapacityKg(s)

  const bom = { spec: s, config, stats, postM, beamM, priceYuan, priceLines, capacityKg, bomText: '' }
  bom.bomText = bomToText(bom)
  return bom
}

// 可复制的纯文本中文摘要。
export function bomToText(bom) {
  const s = normalizeSpec(bom.spec)
  const d = dims(s)
  const st = bom.stats
  const lines = []
  lines.push(s.name)
  lines.push(`类型：${STRUCTURE_TYPES[s.type]}`)
  lines.push(`尺寸：宽 ${d.width.toFixed(2)}m × 高 ${d.height.toFixed(2)}m × 深 ${d.depth.toFixed(2)}m`)
  lines.push(`总重量：${st.weightKg.toFixed(2)} kg`)
  lines.push(`零件总数：${st.partCount}`)
  lines.push(`估算承重（参考）：${bom.capacityKg} kg`)
  lines.push(`参考估价：¥${bom.priceYuan}（参考估价，不是真实报价）`)
  lines.push('算料单：')
  for (const c of st.cutList) {
    lines.push(`- ${c.spec} ${c.section} ${c.len.toFixed(3)}m × ${c.qty}`)
  }
  if (st.panes && st.panes.length) {
    for (const p of st.panes) lines.push(`- ${p.label} ${p.areaM2.toFixed(3)}㎡`)
  }
  lines.push('五金：')
  for (const h of st.hardware) {
    lines.push(`- ${h.name} × ${h.qty}`)
  }
  return lines.join('\n')
}

