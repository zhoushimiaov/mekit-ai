// 中文 prompt 解析 + 自然语言微调。纯 JS，可 import ./spec.js。
import { normalizeSpec, STRUCTURE_TYPES, LEVEL_PITCH_M, POST_H_BASE_M } from './spec.js'
import { estimateCapacityKg, bayWidthForLoad } from './bom.js'

const TYPE_DEFAULTS = {
  shelf: { bays: 3, levels: 4, bayWidth: 0.57, series: '2040', deck: 'rib', sidePanels: true, loadKg: 80 },
  rack: { bays: 3, levels: 4, bayWidth: 1.0, series: '2040', deck: 'rib', sidePanels: false, loadKg: 200 },
  display: { bays: 2, levels: 5, bayWidth: 0.5, series: '2040', deck: 'acrylic', sidePanels: false, color: 'black', loadKg: 40 },
  workbench: { bays: 2, levels: 2, bayWidth: 0.9, series: '2040', deck: 'acrylic', sidePanels: false, loadKg: 150 }
}

export const PRESET_PROMPTS = [
  '咖啡馆靠墙书架，3 米宽，高 2 米，放书和绿植，黑色',
  '仓库储物架，4 米宽，每层承重 200 公斤，要结实',
  '展会用的展架，2 米宽，亚克力层板',
  '家用书架，放在书房，1.8 米宽，银色'
]

function detectType(text) {
  if (/展架|展示|海报|展会/.test(text)) return 'display'
  if (/仓库|仓储|储物|货架|重型/.test(text)) return 'rack'
  if (/工作台|桌子|操作台/.test(text)) return 'workbench'
  return 'shelf'
}

function toMeters(num, unit) {
  if (unit === '厘米' || unit === 'cm') return num / 100
  if (unit === '毫米' || unit === 'mm') return num / 1000
  return num
}

// 中文关键词解析成已 normalize 的 spec（source 'rule'，name 取 prompt 前 12 字或类型名）。
export function parsePrompt(text) {
  const raw = typeof text === 'string' ? text : ''
  const type = detectType(raw)
  const base = {
    ...TYPE_DEFAULTS[type],
    type,
    source: 'rule',
    name: raw.trim().slice(0, 12) || STRUCTURE_TYPES[type]
  }

  // 尺寸：数字 + 单位，离它最近的 宽/长/高 定性（紧贴在后的字优先，其次看前面最近的）。
  let widthM
  let heightM
  const dimRe = /(\d+(?:\.\d+)?)\s*(米|m|厘米|cm|毫米|mm)/g
  let m
  while ((m = dimRe.exec(raw))) {
    const val = toMeters(parseFloat(m[1]), m[2])
    const after = raw[m.index + m[0].length] || ''
    if (after === '宽' || after === '长') {
      if (widthM === undefined) widthM = val
      continue
    }
    if (after === '高') {
      if (heightM === undefined) heightM = val
      continue
    }
    const before = raw.slice(Math.max(0, m.index - 4), m.index)
    let kind = null
    for (let i = before.length - 1; i >= 0; i--) {
      if (before[i] === '宽' || before[i] === '长') { kind = 'width'; break }
      if (before[i] === '高') { kind = 'height'; break }
    }
    if (kind === 'width' && widthM === undefined) widthM = val
    else if (kind === 'height' && heightM === undefined) heightM = val
  }

  if (widthM !== undefined) {
    const bays = Math.min(6, Math.max(1, Math.round(widthM / base.bayWidth)))
    base.bays = bays
    const cand = +(widthM / bays).toFixed(2)
    if (cand >= 0.3 && cand <= 1.2) base.bayWidth = cand
  }
  if (heightM !== undefined) {
    base.levels = Math.min(6, Math.max(1, Math.round((heightM - POST_H_BASE_M) / LEVEL_PITCH_M)))
  }
  const levelM = raw.match(/(\d+)\s*层/)
  if (levelM) base.levels = Math.min(6, Math.max(1, parseInt(levelM[1], 10)))
  const bayM = raw.match(/(\d+)\s*跨/)
  if (bayM) base.bays = Math.min(6, Math.max(1, parseInt(bayM[1], 10)))
  const loadM = raw.match(/(\d+)\s*(公斤|kg|千克)/i)
  if (loadM) base.loadKg = Math.min(500, Math.max(10, parseInt(loadM[1], 10)))

  // 颜色
  if (/香槟/.test(raw)) base.color = 'champagne'
  else if (/黑/.test(raw)) base.color = 'black'
  else if (/银/.test(raw)) base.color = 'silver'

  // 便宜：降档 + 型材层板 + 去侧板
  if (/便宜|省钱|低成本|预算/.test(raw)) {
    base.series = '2020'
    base.deck = 'rib'
    base.sidePanels = false
  }
  // 层板
  if (/亚克力|玻璃板/.test(raw)) base.deck = 'acrylic'
  if (/无层板/.test(raw)) base.deck = 'none'

  // 承重要求（仅置物架/仓储货架）：估算承重不够时缩小跨宽（加跨、总宽不变），
  // 尽量够到要求；跨数上限 6、跨宽下限 0.3，够不到时如实显示估算值（不虚报）。
  if ((type === 'rack' || type === 'shelf') && base.loadKg > estimateCapacityKg(base)) {
    const width = +(base.bays * base.bayWidth).toFixed(2)
    const target = bayWidthForLoad(base.loadKg, base.series)
    if (target < base.bayWidth) {
      const bays = Math.min(6, Math.max(1, Math.round(width / target)))
      const cand = +(width / bays).toFixed(2)
      if (cand >= 0.3) { base.bays = bays; base.bayWidth = cand }
    }
  }

  return normalizeSpec(base)
}

const fmt2 = (n) => n.toFixed(2)
const heightOf = (levels) => levels * LEVEL_PITCH_M + POST_H_BASE_M

// 自然语言微调，返回 { spec, changes }，changes 为中文说明数组。
// 无匹配方向时 changes 为 [] 且 spec 不变。
export function applyRefine(spec, text) {
  const raw = typeof text === 'string' ? text : ''
  const out = normalizeSpec(spec)
  const changes = []

  const wantHigher = /高/.test(raw)
  const wantLower = /矮|低/.test(raw) && !/低成本/.test(raw)
  if (wantHigher && !wantLower && out.levels < 6) {
    const old = out.levels
    out.levels += 1
    changes.push(`层数 ${old} → ${out.levels}，高度 ${fmt2(heightOf(old))}m → ${fmt2(heightOf(out.levels))}m`)
  } else if (wantLower && !wantHigher && out.levels > 1) {
    const old = out.levels
    out.levels -= 1
    changes.push(`层数 ${old} → ${out.levels}，高度 ${fmt2(heightOf(old))}m → ${fmt2(heightOf(out.levels))}m`)
  }

  const wantWider = /宽|长/.test(raw)
  const wantNarrower = /窄|短/.test(raw)
  if (wantWider && !wantNarrower && out.bays < 6) {
    const old = out.bays
    const oldW = old * out.bayWidth
    out.bays += 1
    changes.push(`跨数 ${old} → ${out.bays}，宽度 ${fmt2(oldW)}m → ${fmt2(out.bays * out.bayWidth)}m`)
  } else if (wantNarrower && !wantWider && out.bays > 1) {
    const old = out.bays
    const oldW = old * out.bayWidth
    out.bays -= 1
    changes.push(`跨数 ${old} → ${out.bays}，宽度 ${fmt2(oldW)}m → ${fmt2(out.bays * out.bayWidth)}m`)
  }

  // 便宜 / 省钱：降档，亚克力改型材层板，去侧板。
  if (/便宜|省钱/.test(raw)) {
    if (out.series !== '2020') {
      changes.push(`型材系列 ${out.series} → 2020`)
      out.series = '2020'
    }
    if (out.deck === 'acrylic') {
      changes.push('层板 亚克力 → 型材层板')
      out.deck = 'rib'
    }
    if (out.sidePanels) {
      changes.push('侧板 有 → 无')
      out.sidePanels = false
    }
  }

  // 结实 / 承重：升档，跨数 +1 且保持总宽不变，none 层板改 rib。
  if (/结实|承重|更重|贵一点/.test(raw)) {
    if (out.series !== '2040') {
      changes.push(`型材系列 ${out.series} → 2040`)
      out.series = '2040'
    }
    if (out.bays < 6) {
      const width = out.bays * out.bayWidth
      const newBays = out.bays + 1
      const newBayWidth = +(width / newBays).toFixed(2)
      if (newBayWidth >= 0.3) {
        changes.push(`跨数 ${out.bays} → ${newBays}，单跨宽 ${fmt2(out.bayWidth)}m → ${fmt2(newBayWidth)}m`)
        out.bays = newBays
        out.bayWidth = newBayWidth
      }
    }
    if (out.deck === 'none') {
      changes.push('层板 无 → 型材层板')
      out.deck = 'rib'
    }
  }

  return { spec: normalizeSpec(out), changes }
}

