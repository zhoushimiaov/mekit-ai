// mekit-ai agent — one sentence -> StructureSpec JSON, via OpenRouter (direct browser call).
//
// Pattern borrowed from deco-switch's src/agent.js (OpenRouter direct call,
// strict JSON, validate before it reaches 3D, rule fallback on failure,
// honest labelling); only the pattern, not the interior-scheme logic.
//
// Honesty rules enforced here:
// - The UI labels a spec "AI 生成" only when a real model response produced it.
// - Every failure (no key / offline / timeout / HTTP error / bad JSON) falls back
//   to a deterministic rule spec, labelled "规则", with the reason reported.
// - Model JSON is parsed, completed from the rule fallback, then validated;
//   a bad result never reaches the 3D view.
// - The user's OpenRouter key lives only in this browser's localStorage. It is
//   never written into code, docs, or the repo. Clearing it removes it.

import { normalizeSpec, validateSpec, completeSpec } from './spec.js'
import { parsePrompt } from './rules.js'

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
export const DEFAULT_MODEL = 'openai/gpt-4o-mini'
const KEY_STORAGE = 'mekitai.openrouter.key'
const MODEL_STORAGE = 'mekitai.openrouter.model'

const STRUCTURE_TYPES = ['shelf', 'rack', 'display', 'workbench']

function storageGet (k) {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) || '' : '' } catch { return '' }
}
function storageSet (k, v) {
  try {
    if (typeof localStorage === 'undefined') return
    if (v) localStorage.setItem(k, v); else localStorage.removeItem(k)
  } catch { /* private mode etc: key simply isn't persisted */ }
}

export function getStoredKey () { return storageGet(KEY_STORAGE) }
export function setStoredKey (key) { storageSet(KEY_STORAGE, String(key || '').trim()) }
export function getStoredModel () { return storageGet(MODEL_STORAGE) || DEFAULT_MODEL }
export function setStoredModel (model) { storageSet(MODEL_STORAGE, String(model || '').trim()) }

export const SYSTEM_PROMPT = [
  'You are an aluminum extrusion structure assistant. A user describes in Chinese what they want to build (a shelf, a storage rack, a display stand or a workbench).',
  'Reply with ONLY one JSON object, no markdown fences, no explanation, no extra text.',
  'The JSON must have exactly these fields:',
  '{"type": "shelf", "bays": 3, "levels": 4, "bayWidth": 0.6, "series": "2040", "color": "silver", "deck": "rib", "sidePanels": false, "loadKg": 100}',
  'Rules:',
  '- "type" must be one of shelf, rack, display, workbench. Do not invent other types.',
  '- Do not include "id", "name" or "source" in the JSON; those are added by the app.',
  '- "bays" and "levels" are integers from 1 to 6.',
  '- "bayWidth" is the width of one bay in metres, from 0.3 to 1.2.',
  '- "loadKg" is the load per level in kg, from 10 to 500.',
  '- "series" is "2020" or "2040" only.',
  '- "color" is "silver", "black" or "champagne" only.',
  '- "deck" is "rib", "acrylic" or "none" only.',
  '- "sidePanels" is a boolean.',
  '- The depth is fixed at 0.40 m; never put depth in the JSON.',
  'Mapping hints: a home shelf or bookcase is "shelf"; a warehouse rack with heavy loads is "rack";',
  'an exhibition display stand, often with acrylic decks, is "display";',
  'a desk or worktop, usually 2 levels with the top level as the worktop, is "workbench".'
].join('\n')

// Deterministic rule spec from the prompt — the fallback for every AI failure.
export function ruleFallback (prompt) {
  const spec = parsePrompt(prompt || '')
  if (!spec.name) {
    const seed = (prompt || '').trim().slice(0, 12)
    spec.name = seed || '规则方案'
  }
  return spec
}

const ERROR_TEXT = {
  NO_KEY: '未填 OpenRouter key（key 只存本机浏览器），已用规则方案兜底。',
  OFFLINE: 'AI 请求失败（网络不通或被拦截），已用规则方案兜底。',
  TIMEOUT: 'AI 请求超时，已用规则方案兜底。',
  BAD_JSON: 'AI 返回的内容解析失败，已用规则方案兜底。',
  EMPTY: 'AI 返回的方案没有可用内容，已用规则方案兜底。'
}
export function errorText (code) {
  if (ERROR_TEXT[code]) return ERROR_TEXT[code]
  if (typeof code === 'string' && code.startsWith('HTTP_')) {
    return `AI 请求被拒（HTTP ${code.slice(5)}，可能是 key 无效或模型名不对），已用规则方案兜底。`
  }
  return `AI 请求失败（${code}），已用规则方案兜底。`
}

function stripFences (text) {
  return String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}

// Parse one model reply into a StructureSpec.
// Returns { spec } on success, { error: 'BAD_JSON' | 'EMPTY' } otherwise.
// Missing fields are completed from the rule fallback; illegal enum values
// are corrected by completeSpec and never reach the final spec.
export function parseAiSpec (text, prompt) {
  let json
  try { json = JSON.parse(stripFences(text)) } catch { return { error: 'BAD_JSON' } }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { error: 'EMPTY' }
  if (!STRUCTURE_TYPES.includes(json.type)) return { error: 'EMPTY' }
  const fallback = parsePrompt(prompt || '')
  const spec = completeSpec(json, fallback)
  spec.source = 'ai'
  spec.id = `ai-${Date.now()}`
  spec.name = typeof json.name === 'string' && json.name.trim()
    ? json.name.trim().slice(0, 24)
    : `AI · ${(prompt || '').trim().slice(0, 12) || '方案'}`
  if (prompt) spec.prompt = prompt
  if (!validateSpec(spec).ok) return { error: 'BAD_JSON' }
  return { spec }
}

// One sentence -> { ok: true, spec } or { ok: false, error, fallback }.
// opts: { key, model, fetchFn, timeoutMs } — fetchFn/timeoutMs exist for tests.
export async function generateSpec (prompt, opts = {}) {
  const key = String(opts.key ?? getStoredKey() ?? '').trim()
  if (!key) return { ok: false, error: 'NO_KEY', fallback: ruleFallback(prompt) }
  const model = String(opts.model ?? getStoredModel() ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL
  const fetchFn = opts.fetchFn ?? fetch
  const timeoutMs = opts.timeoutMs ?? 30000
  let res
  try {
    res = await fetchFn(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'HTTP-Referer': typeof location !== 'undefined' ? location.origin : '',
        'X-Title': 'mekit-ai'
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (err) {
    const code = err?.name === 'AbortError' || err?.name === 'TimeoutError' ? 'TIMEOUT' : 'OFFLINE'
    return { ok: false, error: code, fallback: ruleFallback(prompt) }
  }
  if (!res.ok) return { ok: false, error: `HTTP_${res.status}`, fallback: ruleFallback(prompt) }
  let data
  try { data = await res.json() } catch { return { ok: false, error: 'BAD_JSON', fallback: ruleFallback(prompt) } }
  const text = data?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'BAD_JSON', fallback: ruleFallback(prompt) }
  }
  const parsed = parseAiSpec(text, prompt)
  if (parsed.error) return { ok: false, error: parsed.error, fallback: ruleFallback(prompt) }
  if (!validateSpec(parsed.spec).ok) {
    return { ok: false, error: 'BAD_JSON', fallback: ruleFallback(prompt) }
  }
  return { ok: true, spec: parsed.spec }
}

