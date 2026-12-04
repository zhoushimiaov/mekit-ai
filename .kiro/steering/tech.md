# Tech — mekit AI

> 已按 design.md 填实（2026-12-01）。

## 语言与框架

- JavaScript + Vite（静态站，无后端）；Three.js（WebGL 结构渲染，OrbitControls 视角）；node --test（单元测试）。

## 关键依赖

- `three`：结构用 vendored 的铝型材引擎渲染（T 槽截面拉伸 + 角件 + 层板），不加载外部模型文件。
- OpenRouter 直连：只负责“一句话 → StructureSpec JSON”，返回后先校验再渲染；接不通时降级为规则版（见 design.md 风险与兜底）。key 只存浏览器 localStorage。
- 规则引擎与料单：纯函数，无网络依赖，可单元测试。料单数学与 3D 几何同源（computeShelfStats）。

## 约定

- 唯一事实来源是 `StructureSpec` JSON（见 design.md 数据模型）；渲染器、规则引擎、LLM、料单四方只通过它对话。
- 尺寸一律米；颜色只用 `silver | black | champagne`；型材只用 `2020 | 2040`；层板只用 `rib | acrylic | none`。
- 估价一律标“参考估价，不是真实报价”；承重一律标“估算承重（参考）”。
- 命名：`StructureSpec` / `parsePrompt` / `applyRefine` / `buildBom` / `generateSpec` / `createViewer` / `validateSpec`；任务状态用 [TODO] / [IN_PROGRESS] / [DONE]。

