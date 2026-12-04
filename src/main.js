import { createViewer } from './viewer.js'
import { parsePrompt, applyRefine, PRESET_PROMPTS } from './rules.js'
import {
  generateSpec, ruleFallback, errorText,
  getStoredKey, setStoredKey, getStoredModel, setStoredModel, DEFAULT_MODEL
} from './agent.js'
import { validateSpec, dims, STRUCTURE_TYPES } from './spec.js'
import { buildBom } from './bom.js'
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

function setStatus (text) { statusEl.textContent = text }

function fmt (n) {
  const v = Math.round(n * 100) / 100
  return String(v)
}

function sourceLabel (spec) {
  return spec.source === 'ai' ? 'AI 生成' : '规则引擎'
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
  bomMetaEl.textContent =
    `${STRUCTURE_TYPES[spec.type] || spec.type} · 宽 ${fmt(d.width)}m × 高 ${fmt(d.height)}m × 深 0.40m` +
    ` · 总重 ${fmt(bom.stats.weightKg)}kg · 零件 ${bom.stats.partCount}件` +
    ` · 估算承重 ${fmt(bom.capacityKg)}kg（参考）· 参考估价 ¥${fmt(bom.priceYuan)}`
  dimsBarEl.textContent = `宽 ${fmt(d.width)}m × 高 ${fmt(d.height)}m × 深 0.40m`

  bomLinesEl.replaceChildren()
  const cutTitle = document.createElement('h3')
  cutTitle.textContent = '下料单'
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
  hwTitle.textContent = '五金'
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
    setStatus('方案无效，未切换：' + (specErrorText(check) || '参数超出范围'))
    return false
  }
  if (pushHistory && current) history.push(current)
  current = spec
  viewer.apply(spec)
  renderBom(spec)
  setStatus(`已生成：${spec.name}（${sourceLabel(spec)}）${label || ''}`)
  revertBtn.disabled = history.length === 0
  return true
}

revertBtn.addEventListener('click', () => {
  const prev = history.pop()
  if (!prev) return
  current = prev
  viewer.apply(prev)
  renderBom(prev)
  setStatus(`已换回：${prev.name}`)
  revertBtn.disabled = history.length === 0
})

// OpenRouter key/model: pasted by the user, kept only in this browser's
// localStorage — never in code, docs, or the repo.
keyInput.value = getStoredKey()
modelInput.value = getStoredModel()
keyInput.addEventListener('change', () => {
  setStoredKey(keyInput.value)
  setStatus(keyInput.value.trim()
    ? 'OpenRouter key 已保存到本机浏览器（可随时删掉）。'
    : 'OpenRouter key 已清除，AI 生成将用规则方案兜底。')
})
modelInput.addEventListener('change', () => {
  setStoredModel(modelInput.value)
  setStatus('模型已保存：' + (modelInput.value.trim() || DEFAULT_MODEL))
})

// Preset chips: one button per example prompt; click fills the input and
// generates with the rule engine right away.
for (const preset of PRESET_PROMPTS) {
  const chip = document.createElement('button')
  chip.className = 'chip'
  chip.type = 'button'
  chip.textContent = preset
  chip.addEventListener('click', () => {
    promptInput.value = preset
    applySpec(parsePrompt(preset), '（示例）')
  })
  presetChipsEl.appendChild(chip)
}

ruleBtn.addEventListener('click', () => {
  applySpec(parsePrompt(promptInput.value), '（规则引擎）')
})

aiBtn.addEventListener('click', async () => {
  const prompt = promptInput.value.trim()
  if (!prompt) { setStatus('先写一句话，比如“咖啡馆靠墙书架，3 米宽，高 2 米，黑色”，再点 AI 生成。'); return }
  aiBtn.disabled = true
  ruleBtn.disabled = true
  setStatus('AI 生成中……（OpenRouter）')
  try {
    const result = await generateSpec(prompt, {
      key: keyInput.value.trim(),
      model: modelInput.value.trim() || DEFAULT_MODEL
    })
    if (result.ok) {
      applySpec(result.spec)
    } else {
      applySpec(result.fallback)
      setStatus(`AI 生成失败：${errorText(result.error)} 已切回规则方案。`)
    }
  } finally {
    aiBtn.disabled = false
    ruleBtn.disabled = false
  }
})

function doRefine (text) {
  const t = (text || '').trim()
  if (!t) { setStatus('先写一句怎么改，比如“再高点”。'); return }
  if (!current) { setStatus('先生成一个结构，再按这句话改。'); return }
  const { spec, changes } = applyRefine(current, t)
  if (!changes || changes.length === 0) {
    setStatus('这句话没改动结构，试试 再高点 / 便宜点 / 承重再大点')
    return
  }
  applySpec(spec, `（已改：${changes.join('；')}）`)
}

refineGoBtn.addEventListener('click', () => doRefine(refineInput.value))
document.querySelectorAll('[data-refine]').forEach((btn) => {
  btn.addEventListener('click', () => doRefine(btn.dataset.refine))
})

copyBomBtn.addEventListener('click', async () => {
  if (!currentBom) { setStatus('先生成一个结构，再复制料单。'); return }
  const text = currentBom.bomText
  try {
    await navigator.clipboard.writeText(text)
    setStatus('料单已复制')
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
      setStatus(ok ? '料单已复制' : '复制失败，请手动复制料单内容。')
    } catch (e2) {
      setStatus('复制失败，请手动复制料单内容。')
    }
  }
})

// First paint: the cafe bookshelf example, so the 3D view is never empty.
applySpec(parsePrompt(PRESET_PROMPTS[0]), '（示例）')

