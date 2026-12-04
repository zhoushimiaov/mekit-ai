import { createViewer } from './viewer.js'
import { parsePrompt, applyRefine, PRESET_PROMPTS } from './rules.js'
import {
  generateSpec, ruleFallback, errorText,
  getStoredKey, setStoredKey, getStoredModel, setStoredModel, DEFAULT_MODEL
} from './agent.js'
import { validateSpec, dims, STRUCTURE_TYPES } from './spec.js'
import { buildBom } from './bom.js'
import './fonts.css'
import './style.css'

const $ = (id) => document.getElementById(id)
const viewEl = $('view')
const dimsBarEl = $('dims-bar')
const promptInput = $('prompt')
const presetChipsEl = $('preset-chips')
const ruleBtn = $('rule-generate')
const aiBtn = $('ai-generate')
const keyInput = $('or-key')
const modelInput = $('or-model')
const refineInput = $('refine-input')
const refineGoBtn = $('refine-go')
const bomNameEl = $('bom-name')
const bomMetaEl = $('bom-meta')
const bomLinesEl = $('bom-lines')
const copyBomBtn = $('copy-bom')
const statusEl = $('status')
const revertBtn = $('revert')

const viewer = createViewer(viewEl)
let current = null
let currentBom = null
const history = []

// Display-only English labels, aligned with the Chinese constants in
// rules.js / spec.js (those stay Chinese — tests assert their exact text).
const TYPE_EN = { shelf: 'Shelf', rack: 'Warehouse rack', display: 'Display stand', workbench: 'Workbench' }
const PRESET_EN = [
  'Café bookshelf, 3 m wide, 2 m tall, books & plants, black',
  'Warehouse rack, 4 m wide, 200 kg per tier, heavy-duty',
  'Expo display stand, 2 m wide, acrylic decks',
  'Home bookshelf for the study, 1.8 m wide, silver'
]

function setStatus (text) { statusEl.textContent = text }

function fmt (n) {
  const v = Math.round(n * 100) / 100
  return String(v)
}

function sourceLabel (spec) {
  return spec.source === 'ai' ? 'AI 生成 · AI' : '规则引擎 · Rules'
}

function specErrorText (check) {
  if (!check) return ''
  const list = check.errors || check.missing || check.reasons
  if (Array.isArray(list) && list.length) return list.join('、')
  return check.message || ''
}

function renderBom (spec) {
  const bom = buildBom(spec)
  currentBom = bom
  const d = dims(spec)
  bomNameEl.textContent = spec.name
  // BOM summary as mekit's spec-grid: big dimension numbers (2x2) plus a
  // caption line with parts count and estimated load. Display markup only;
  // the numbers come from the same buildBom/dims data as before.
  bomMetaEl.innerHTML =
    `<div class="spec-grid">` +
    `<div class="spec-cell"><span class="k">宽度 W</span><span class="v">${fmt(d.width)}<small> m</small></span></div>` +
    `<div class="spec-cell"><span class="k">高度 H</span><span class="v">${fmt(d.height)}<small> m</small></span></div>` +
    `<div class="spec-cell"><span class="k">总重 WEIGHT</span><span class="v">${fmt(bom.stats.weightKg)}<small> kg</small></span></div>` +
    `<div class="spec-cell"><span class="k">参考估价 REF. PRICE</span><span class="v">¥${fmt(bom.priceYuan)}</span></div>` +
    `</div>` +
    `<p class="bom-sub">${STRUCTURE_TYPES[spec.type] || spec.type} · 零件 ${bom.stats.partCount}件 · 估算承重 ${fmt(bom.capacityKg)}kg（参考）` +
    `<span class="en">${TYPE_EN[spec.type] || spec.type} · ${bom.stats.partCount} parts · Est. load ${fmt(bom.capacityKg)}kg (ref)</span></p>`
  dimsBarEl.textContent = `W ${fmt(d.width)} m × H ${fmt(d.height)} m × D 0.40 m`

  bomLinesEl.replaceChildren()
  const cutTitle = document.createElement('h3')
  cutTitle.textContent = '下料单 · CUT LIST'
  bomLinesEl.appendChild(cutTitle)
  for (const row of bom.stats.cutList || []) {
    const line = document.createElement('div')
    line.className = 'bom-line'
    const left = document.createElement('span')
    left.textContent = `${row.spec} ${row.section} · ${fmt(row.len * 1000)}mm`
    const right = document.createElement('span')
    right.textContent = `× ${row.qty}`
    line.append(left, right)
    bomLinesEl.appendChild(line)
  }
  const hwTitle = document.createElement('h3')
  hwTitle.textContent = '五金 · HARDWARE'
  bomLinesEl.appendChild(hwTitle)
  for (const row of bom.stats.hardware || []) {
    const line = document.createElement('div')
    line.className = 'bom-line'
    const left = document.createElement('span')
    left.textContent = row.name
    const right = document.createElement('span')
    right.textContent = `× ${row.qty}`
    line.append(left, right)
    bomLinesEl.appendChild(line)
  }
}

function applySpec (spec, label, pushHistory = true) {
  const check = validateSpec(spec)
  if (check && check.ok === false) {
    setStatus('方案无效，未切换 Invalid spec, not applied: ' + (specErrorText(check) || '参数超出范围'))
    return false
  }
  if (pushHistory && current) history.push(current)
  current = spec
  viewer.apply(spec)
  renderBom(spec)
  setStatus(`已生成 Generated: ${spec.name}（${sourceLabel(spec)}）${label || ''}`)
  revertBtn.disabled = history.length === 0
  return true
}

revertBtn.addEventListener('click', () => {
  const prev = history.pop()
  if (!prev) return
  current = prev
  viewer.apply(prev)
  renderBom(prev)
  setStatus(`已换回 Back to: ${prev.name}`)
  revertBtn.disabled = history.length === 0
})

// OpenRouter key/model: pasted by the user, kept only in this browser's
// localStorage — never in code, docs, or the repo.
keyInput.value = getStoredKey()
modelInput.value = getStoredModel()
keyInput.addEventListener('change', () => {
  setStoredKey(keyInput.value)
  setStatus(keyInput.value.trim()
    ? 'OpenRouter key 已保存到本机浏览器 · Saved locally — delete anytime.'
    : 'OpenRouter key 已清除 · Cleared — AI generation falls back to rules.')
})
modelInput.addEventListener('change', () => {
  setStoredModel(modelInput.value)
  setStatus('模型已保存 Model saved: ' + (modelInput.value.trim() || DEFAULT_MODEL))
})

// Preset chips: one button per example prompt; click fills the input and
// generates with the rule engine right away. The prompt itself stays
// Chinese (the parser is Chinese-keyword based); the English line is
// display-only.
for (let i = 0; i < PRESET_PROMPTS.length; i++) {
  const preset = PRESET_PROMPTS[i]
  const chip = document.createElement('button')
  chip.className = 'chip'
  chip.type = 'button'
  const cn = document.createElement('span')
  cn.className = 'chip-cn'
  cn.textContent = preset
  const en = document.createElement('span')
  en.className = 'chip-en'
  en.textContent = PRESET_EN[i] || ''
  chip.append(cn, en)
  chip.addEventListener('click', () => {
    promptInput.value = preset
    applySpec(parsePrompt(preset), '（示例 · Example)')
  })
  presetChipsEl.appendChild(chip)
}

ruleBtn.addEventListener('click', () => {
  applySpec(parsePrompt(promptInput.value), '（规则引擎 · Rules)')
})

aiBtn.addEventListener('click', async () => {
  const prompt = promptInput.value.trim()
  if (!prompt) { setStatus('先写一句话再点 AI 生成 · Write one sentence first, e.g. “咖啡馆靠墙书架，3 米宽，高 2 米，黑色”, then Generate with AI.'); return }
  aiBtn.disabled = true
  ruleBtn.disabled = true
  setStatus('AI 生成中…… · Generating with AI… (OpenRouter)')
  try {
    const result = await generateSpec(prompt, {
      key: keyInput.value.trim(),
      model: modelInput.value.trim() || DEFAULT_MODEL
    })
    if (result.ok) {
      applySpec(result.spec)
    } else {
      applySpec(result.fallback)
      setStatus(`AI 生成失败 AI failed: ${errorText(result.error)} — 已切回规则方案 Fell back to rules.`)
    }
  } finally {
    aiBtn.disabled = false
    ruleBtn.disabled = false
  }
})

function doRefine (text) {
  const t = (text || '').trim()
  if (!t) { setStatus('先写一句怎么改 · Say how to change it first, e.g. “再高点 · taller”.'); return }
  if (!current) { setStatus('先生成一个结构，再按这句话改 · Generate a structure first, then tweak it.'); return }
  const { spec, changes } = applyRefine(current, t)
  if (!changes || changes.length === 0) {
    setStatus('这句话没改动结构 · No change — try 再高点 / 便宜点 / 承重再大点 (taller / cheaper / stronger)')
    return
  }
  applySpec(spec, `（已改 Changes: ${changes.join('；')}）`)
}

refineGoBtn.addEventListener('click', () => doRefine(refineInput.value))
document.querySelectorAll('[data-refine]').forEach((btn) => {
  btn.addEventListener('click', () => doRefine(btn.dataset.refine))
})

copyBomBtn.addEventListener('click', async () => {
  if (!currentBom) { setStatus('先生成一个结构，再复制料单 · Generate a structure first, then copy the BOM.'); return }
  const text = currentBom.bomText
  try {
    await navigator.clipboard.writeText(text)
    setStatus('料单已复制 · BOM copied')
    return
  } catch (e) {
    // Clipboard API unavailable (permissions / non-secure context): fall back
    // to a hidden textarea + execCommand, then to a manual-copy hint.
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      setStatus(ok ? '料单已复制 · BOM copied' : '复制失败，请手动复制料单内容 · Copy failed — please copy the BOM manually.')
    } catch (e2) {
      setStatus('复制失败，请手动复制料单内容 · Copy failed — please copy the BOM manually.')
    }
  }
})

// First paint: the cafe bookshelf example, so the 3D view is never empty.
applySpec(parsePrompt(PRESET_PROMPTS[0]), '（示例 · Example)')

