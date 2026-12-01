# Design — mekit AI

> 2026-12-01。V1 实现以本文件为准；与 deco-switch 不同的地方以这里为准。

## 数据模型：StructureSpec

唯一事实来源。渲染器、规则引擎、LLM、料单四方只通过它对话。

```js
{
  id: string,                 // 'rule-...' | 'ai-...'
  name: string,               // 方案名，如“咖啡馆靠墙书架”
  source: 'ai' | 'rule',
  type: 'shelf' | 'rack' | 'display' | 'workbench',  // 置物架 / 仓储货架 / 展架 / 工作台
  bays: int 1..6,             // 跨数
  levels: int 1..6,           // 层数
  bayWidth: number 0.3..1.2,  // 单跨宽（米）
  series: '2020' | '2040',
  color: 'silver' | 'black' | 'champagne',
  deck: 'rib' | 'acrylic' | 'none',  // 型材层板 / 磨砂亚克力 / 无
  sidePanels: boolean,        // 背板
  loadKg: number 10..500,     // 每层承重要求 kg
  prompt?: string
}
// 派生：width = bays * bayWidth；height = levels * 0.45 + 0.05；depth = 0.40（引擎固定）
```

- `normalizeSpec`：缺失/越界/非法枚举一律钳制到安全值（见 src/spec.js）。
- `validateSpec`：对原始输入校验，返回 `{ok, missing[]}`。
- `completeSpec(json, fallbackSpec)`：以规则底为基础，用 JSON 里校验通过的字段覆盖。
- `specToEngineConfig(spec)`：转 buildShelf 配置；workbench 类型时仅顶层保留层板（台面），其余层为 'none'。

## 模块

| 模块 | 职责 | 依赖 |
|---|---|---|
| `src/spec.js` | 契约：常量、normalize/validate/complete、dims、引擎映射 | —（纯 JS） |
| `src/rules.js` | `parsePrompt`（中文关键词 → spec）、`applyRefine`（高/价/承重三方向）、`PRESET_PROMPTS` | spec.js |
| `src/agent.js` | `generateSpec`（OpenRouter 直连）、`parseAiSpec`、`ruleFallback`、`errorText` | spec.js、rules.js |
| `src/bom.js` | `computeQuantities`（纯算装配数量）、`buildBom`（料单 + 估价 + 估算承重）、`bomToText` | spec.js、alu/buildShelf.js（computeShelfStats） |
| `src/viewer.js` | `createViewer`：Three.js 渲染 + OrbitControls + 相机自适应 | spec.js、alu/buildShelf.js |
| `src/main.js` | 唯一碰 DOM 的模块：生成 / 追改 / 料单渲染 / 复制 / 换回 | 以上全部 |
| `src/alu/*` | vendored 引擎（MIT）：buildShelf 装配 + computeShelfStats 算料 | three |

## 规则引擎（parsePrompt）

- 类型关键词：展架/展示/海报/展会 → display；仓库/仓储/储物/货架/重型 → rack；工作台/桌子/操作台 → workbench；默认 shelf。
- 数字：`(\d+(\.\d+)?)\s*(米|m|厘米|cm|毫米|mm)`（带 宽/长 定 width，带 高 定 height）、`(\d+)\s*层`、`(\d+)\s*跨`、`(\d+)\s*(公斤|kg|千克)`。
- 颜色：黑 → black、香槟 → champagne、银 → silver；便宜/省钱 → 2020 + rib + 无背板；亚克力/玻璃板 → acrylic。
- 各类型默认值见 src/rules.js；width → bays = round(width / bayWidth)，height → levels = round((height - 0.05) / 0.45)，均钳制 1..6。

## 追改（applyRefine）

- 高/更高 → levels+1；矮/低 → levels-1；宽/长 → bays+1；窄/短 → bays-1。
- 便宜/省钱 → series 2020、deck acrylic→rib、sidePanels false。
- 结实/承重/更重 → series 2040、跨数+1 且总宽不变（bayWidth = width / 新跨数）、deck 为 'none' 时改 'rib'。
- 返回 `{spec, changes[]}`，changes 为中文说明（如“层数 4 → 5，高度 1.85m → 2.30m”）；无匹配方向时不改。

## AI 层（agent.js）

- OpenRouter 直连（`https://openrouter.ai/api/v1/chat/completions`，默认 `openai/gpt-4o-mini`，30 秒超时，`response_format: {type:'json_object'}`，temperature 0.7）。
- SYSTEM_PROMPT 要求只返回一个 JSON 对象（恰好是 StructureSpec 的字段，id/name/source 不用模型给；深度固定 0.40 不出现在 JSON 里），并给出四种类型的映射提示。
- `parseAiSpec`：去 fence → JSON.parse → type 非法判 EMPTY → completeSpec 补齐 → validateSpec；不通过判 BAD_JSON。
- 失败码：NO_KEY / OFFLINE / TIMEOUT / BAD_JSON / EMPTY / HTTP_xxx；所有失败分支都带规则 fallback。
- key/model 只存 localStorage（`mekitai.openrouter.key` / `mekitai.openrouter.model`）。

## 料单（bom.js）

- `computeQuantities(cfg)` 纯算装配数量，与 buildShelf 的几何装配同源（立柱、背横梁、前支撑梁、侧横梁、层板条、侧板条、亚克力板、角件、托架、支脚）。
- `buildBom(spec)` 调 `computeShelfStats` 得 cutList / hardware / panes / weightKg / partCount，再算估价与估算承重。
- 估价（参考）：型材 2020 每米 18 元、2040 每米 28 元；层板条 12 元/米；侧板条 8 元/米；亚克力 180 元/平方米；五金：角件 12 元/个、螺栓 2 元/个、托架 15 元/个、支脚 8 元/个、卡扣 1.5 元/个。UI 必须标“参考估价，不是真实报价”。
- 估算承重（参考）：2040 在 0.6m 跨时 150kg、2020 在 0.6m 跨时 80kg，按 (0.6/bayWidth)² 缩放，钳制 10..400，取整到 5。

## 渲染（viewer.js）

- 浅色背景 #eef0f2 + 地面网格 + 阴影；`buildShelf(specToEngineConfig(spec), false)`（不要摆件）。
- `apply(spec)`：dispose 旧组 → 建新组 → 按 bounds 的 W/H 调整相机 target (0, H/2, 0) 与距离。
- 尺寸显示：视图下方尺寸条（宽 × 高 × 深）+ 料单区的尺寸行。

## 风险与兜底

- Kiro agent hooks 是 IDE/CLI 内的自动化，静态网页调不到（2026-11-21 已核实，见 deco-switch 的 design.md）：网页端走 OpenRouter 直连；Kiro 的使用体现在 specs/steering（Kiro spec-driven 开发证据）与 .kiro/hooks。
- 模型返回不可信：先校验再进 3D，坏 JSON/非法枚举一律拒绝并规则兜底。
- 引擎深度固定 0.40m：spec 不设 depth 变量，不假装可调。
- 估价与承重都是模型估算：文案必须带“参考/估算”字样，绝不写成真实报价或承重保证。

## 投稿文案草稿（Devpost 粘贴用，待用户复核）

- 标题：mekit AI — one sentence to a shoppable aluminum structure
- 一句话：Describe what you need in one sentence; mekit AI generates a parametric aluminum-extrusion structure with a 3D preview and a real bill of materials — parts, weight, and a reference price — and lets you refine it in plain language.
- 场景：小店主、展陈搭建者、家居用户需要定制架子却不会 CAD 与参数化配置；mekit AI 把门槛从“懂零件”降到“说得出需求”。
- Kiro 使用：spec-driven 开发（.kiro/specs/mekit-ai 三件套 + steering），test-on-save hook。
- 复用披露：铝型材引擎复用自 zhoushimiaov/alu-extrusion-configurator（MIT，2026-09-15 创建）；AI 直连层模式源自本团队的 Kiroween 作品 interior-design-deco-switch；本应用为 2026-12-01 至 12-04 为 Kiroween 新建。
