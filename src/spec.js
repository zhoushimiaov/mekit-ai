// StructureSpec 共享契约：三个小组共用，一字不改。
// 纯 JS，不 import 浏览器 / Three.js。

export const STRUCTURE_TYPES = { shelf: '置物架', rack: '仓储货架', display: '展架', workbench: '工作台' }
export const SERIES_LIST = ['2020', '2040']
export const COLOR_LIST = ['silver', 'black', 'champagne'] // 银色 / 黑色 / 香槟色
export const DECK_LIST = ['rib', 'acrylic', 'none'] // 型材层板 / 磨砂亚克力 / 无
export const DEPTH_M = 0.40 // 引擎固定深度（buildShelf 的 DEPTH 常量）
export const LEVEL_PITCH_M = 0.45 // 层高
export const POST_H_BASE_M = 0.05

const DEFAULTS = {
  type: 'shelf',
  bays: 3,
  levels: 4,
  bayWidth: 0.57,
  series: '2040',
  color: 'silver',
  deck: 'rib',
  sidePanels: true,
  loadKg: 80
}

function clampInt(value, lo, hi, fallback) {
  if (!Number.isFinite(value)) return fallback
  return Math.min(hi, Math.max(lo, Math.round(value)))
}

function clampNum(value, lo, hi, fallback) {
  if (!Number.isFinite(value)) return fallback
  return Math.min(hi, Math.max(lo, value))
}

// 缺失 / 越界 / 非法枚举一律钳制到安全值。
export function normalizeSpec(spec) {
  const s = spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : {}
  const type = Object.prototype.hasOwnProperty.call(STRUCTURE_TYPES, s.type) ? s.type : DEFAULTS.type
  const out = {
    id: typeof s.id === 'string' && s.id.trim() ? s.id : `rule-${Date.now()}`,
    name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : STRUCTURE_TYPES[type],
    source: s.source === 'ai' || s.source === 'rule' ? s.source : 'rule',
    type,
    bays: clampInt(s.bays, 1, 6, DEFAULTS.bays),
    levels: clampInt(s.levels, 1, 6, DEFAULTS.levels),
    bayWidth: +clampNum(s.bayWidth, 0.3, 1.2, DEFAULTS.bayWidth).toFixed(2),
    series: SERIES_LIST.includes(s.series) ? s.series : DEFAULTS.series,
    color: COLOR_LIST.includes(s.color) ? s.color : DEFAULTS.color,
    deck: DECK_LIST.includes(s.deck) ? s.deck : DEFAULTS.deck,
    sidePanels: typeof s.sidePanels === 'boolean' ? s.sidePanels : DEFAULTS.sidePanels,
    loadKg: clampInt(s.loadKg, 10, 500, DEFAULTS.loadKg)
  }
  if (typeof s.prompt === 'string') out.prompt = s.prompt
  return out
}

function isValidType(v) { return Object.prototype.hasOwnProperty.call(STRUCTURE_TYPES, v) }
function isValidBays(v) { return Number.isInteger(v) && v >= 1 && v <= 6 }
function isValidLevels(v) { return Number.isInteger(v) && v >= 1 && v <= 6 }
function isValidBayWidth(v) { return Number.isFinite(v) && v >= 0.3 && v <= 1.2 }
function isValidSeries(v) { return SERIES_LIST.includes(v) }
function isValidColor(v) { return COLOR_LIST.includes(v) }
function isValidDeck(v) { return DECK_LIST.includes(v) }
function isValidSidePanels(v) { return typeof v === 'boolean' }
function isValidLoadKg(v) { return Number.isFinite(v) && v >= 10 && v <= 500 }

const FIELD_CHECKS = {
  type: isValidType,
  bays: isValidBays,
  levels: isValidLevels,
  bayWidth: isValidBayWidth,
  series: isValidSeries,
  color: isValidColor,
  deck: isValidDeck,
  sidePanels: isValidSidePanels,
  loadKg: isValidLoadKg
}

// 对原始输入校验，返回 { ok, missing }，missing 列出缺失或非法字段名。
export function validateSpec(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return { ok: false, missing: ['<not an object>'] }
  }
  const missing = []
  for (const [field, check] of Object.entries(FIELD_CHECKS)) {
    if (!check(spec[field])) missing.push(field)
  }
  return { ok: missing.length === 0, missing }
}

// 以 fallbackSpec 为底，用 json 里逐字段校验通过的值覆盖，返回完整 spec。
export function completeSpec(json, fallbackSpec) {
  const out = normalizeSpec(fallbackSpec)
  if (!json || typeof json !== 'object' || Array.isArray(json)) return out
  for (const [field, check] of Object.entries(FIELD_CHECKS)) {
    if (check(json[field])) out[field] = json[field]
  }
  if (typeof json.id === 'string' && json.id.trim()) out.id = json.id
  if (typeof json.source === 'string' && (json.source === 'ai' || json.source === 'rule')) out.source = json.source
  if (typeof json.prompt === 'string') out.prompt = json.prompt
  if (typeof json.name === 'string' && json.name.trim()) {
    out.name = json.name.trim()
  } else if (isValidType(json.type)) {
    out.name = STRUCTURE_TYPES[json.type]
  }
  return out
}

// 返回 { width, height, depth }（米，数值保留 2 位小数）。
export function dims(spec) {
  const s = normalizeSpec(spec)
  return {
    width: +(s.bays * s.bayWidth).toFixed(2),
    height: +(s.levels * LEVEL_PITCH_M + POST_H_BASE_M).toFixed(2),
    depth: +DEPTH_M.toFixed(2)
  }
}

// 转 buildShelf 的配置。workbench：全部先填 'none'、仅顶层取 deck
//（若 deck 为 'none' 则顶层用 'acrylic'）。
export function specToEngineConfig(spec) {
  const s = normalizeSpec(spec)
  let decks = Array(s.levels).fill(s.deck)
  if (s.type === 'workbench') {
    decks = Array(s.levels).fill('none')
    decks[s.levels - 1] = s.deck === 'none' ? 'acrylic' : s.deck
  }
  return {
    bays: s.bays,
    levels: s.levels,
    series: s.series,
    color: s.color,
    decks,
    backs: null,
    bayWidths: Array(s.bays).fill(s.bayWidth),
    sidePanels: s.sidePanels,
    props: false
  }
}

