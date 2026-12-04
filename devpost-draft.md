# Kiroween 2026 — Devpost 投稿文案草稿（mekit AI，待复核，未提交）

> 状态：草稿，2026-12-01 晚备好。交稿截止 **2026-12-05 06:00（北京时间）**；Devpost 账号 shimiaozhou@gmail.com；现有草稿名还是 interior design deco switch，提交前须改成 mekit AI。
>
> 诚实口径（已核实，不可改口）：价格是参考估价、承重是估算值，不是真实报价与承重保证（README 已写明）。Kiro agent hooks 没有网页可调的公开接口，网页端 LLM 走 **OpenRouter 直连**，不消耗 Kiro credits；Kiro 在本项目里用于开发期——`.kiro/` steering、specs 和保存代码自动跑测试的 hooks。仓库链接 https://github.com/zhoushimiaov/mekit-ai ，线上体验 https://zhoushimiaov.github.io/mekit-ai/ 。

## 已核实、可直接用的事实

- 一句话中文需求 → 参数化铝型材结构：Three.js 3D 预览 + 真实料单（零件、数量、总重量、参考估价）+ 大白话追改（"再高点""便宜点""承重再大点"）。
- 4 种结构类型：置物架 / 仓储货架 / 展架 / 工作台；4 个预设已逐条验证（规则链路）：
  - 咖啡馆书架：shelf 5 跨 × 4 层，3.00 × 1.85 m，104.1 kg，¥8641，估算承重 150 kg
  - 仓库储物架：rack 6 跨 × 4 层，4.02 × 1.85 m，122.4 kg，¥9624，估算承重 120 kg
  - 展会展架：display 4 跨 × 5 层，2.00 × 2.30 m，74.4 kg，¥4562
  - 家用书架：shelf 3 跨 × 4 层，1.80 × 1.85 m，61.4 kg，¥4838
- 追改三方向验证过："再高点"层数 4→5、"便宜点"2040→2020 去侧板、"承重再大点"跨数 4→5 总宽不变；1 跨 1 层边缘 case 也验过（6.53 kg，¥520）。
- AI 生成：页面贴自己的 OpenRouter key（只存本机 localStorage，不进代码和仓库），默认模型 `openai/gpt-4o-mini`，30 秒超时；模型返回先校验、补齐，通过才进 3D；没 key、离线、超时、401、坏 JSON、空回复自动回落到规则变体并在状态栏说清原因；只有真实模型返回时才标"AI 生成"。没 key 也能玩：中文关键词解析直接生成确定性结构。
- 料单数学与 3D 几何同源（computeShelfStats），价格两次计算完全一致。
- 测试 50/50 通过，build 2.32 秒；仓库 31 个文件，MIT，根目录含 `/.kiro`。
- 承重上限（诚实说明）：仓库预设要求 200 kg/层，6 跨顶的估算承重是 120 kg，页面如实显示，不虚报。"承重再大点"到 6 跨顶后就推不动，这是 v1 的上限。

## Devpost 字段草稿（英文，投稿页直接粘贴）

**Title:** mekit AI

**Tagline:** One sentence in, one buildable aluminium structure out — 3D preview, real parts list, plain-language tweaks.

**What it does:**
Small shops, exhibitors and homeowners need custom aluminium shelving all the time — and the configurators built for them demand extrusion profiles, spans and connectors up front. mekit AI drops that bar from "know the parts" to "say what you need". Type one sentence — "a 3-metre café bookshelf, matte black" — and you get a parametric aluminium structure in 3D, a real bill of materials (parts, quantities, total weight, reference price) and plain-language follow-ups: "taller", "cheaper", "stronger". Four structure types ship with it (shelf, warehouse rack, display stand, workbench), four one-click presets, and a rule engine that works fully offline with no API key. Prices are reference estimates and load figures are estimates, labelled as such in the app.

**How we built it (Frankenstein):**
Three pieces stitched through a single StructureSpec JSON. A Three.js structure renderer and BOM engine, vendored from the author's own mekit aluminium-extrusion configurator (MIT, created 2026-09-15, disclosed in the README); a deterministic Chinese keyword rule engine that parses a sentence into a spec and handles follow-up tweaks offline; and an LLM agent that generates the same spec from free text. Kiro held the project together in development: `.kiro/` steering, specs and a test-on-save hook. One honest detour: Kiro agent hooks have no public web API for a static page (checked against kiro.dev), so the in-page agent calls the LLM via OpenRouter directly, with the user's own key pasted in the browser and stored only in localStorage. Every model reply is validated and completed before it touches the 3D view; bad JSON never reaches the renderer, and only a real model reply is ever labelled "AI generated". 50/50 tests pass; build takes 2.32 s.

**Challenges we ran into:**
The load question. A warehouse preset asks for 200 kg per tier, and the honest estimate tops out at 120 kg within the six-span limit — so the app shows the gap instead of faking it, and the "stronger" tweak narrows spans until it hits the same ceiling. The other challenge was trust in the AI path: an LLM can return a half spec or an illegal value, so the adapter validates, completes and falls back to a rule variant with the reason named in the status bar across six failure modes (no key, offline, timeout, 401, bad JSON, empty reply).

**Accomplishments that we're proud of:**
A sentence-to-structure loop that ends in a buildable parts list, not a picture; a rule engine that works fully offline; and a failure path that never lies about where a spec came from — or how much it can hold.

**What we learned:**
For AI-generated hardware, validation is the product: the spec contract matters more than the model. And a static page cannot call IDE automation, no matter how good the plan sentence sounds — check the API surface before building on it.

**What's next for mekit AI:**
Cut lists and supplier-ready drawings, saved user structures, and a shareable link per structure.

**Built with:** Vite, Three.js, OpenRouter, Kiro (.kiro specs / steering / dev hooks), mekit alu-extrusion-configurator

## 演示视频 60–90 秒（待录，分镜）

1. （0–15 秒）首页，点"咖啡馆书架"预设：一句话输入框 → 3D 结构出现 + 料单（¥8641、104.1 kg）。
2. （15–35 秒）清空，手动输入"仓库储物架，每层承重 200 公斤"，生成，镜头停在料单承重一栏（估算 120 kg，如实显示）。
3. （35–55 秒）大白话追改：输入"再高点"，层数 4→5，3D 实时变高；再输入"便宜点"，型材降档、价格下降。
4. （55–75 秒）点"复制料单"，切到仓库链接收尾：GitHub 仓库 + 线上体验地址。
5. 旁白一句话：不懂型材的人，说一句话就能拿到能下单的架子。

## 交稿前还缺的东西

1. shimiao 看过线上体验并确认版本无误（视频与投稿都等这一步）。
2. 录 60–90 秒演示视频（按上面分镜），传 YouTube（须公开链接）。
3. 截图 2–3 张（生成一次 + 追改一次 + 料单）。
4. Devpost 草稿改名并替换全部字段（标题、描述、仓库链接、线上体验链接、视频链接、Kiro 使用说明），确认复用披露已写进投稿描述。
5. 12-05 06:00 前提交，提交后确认状态为已交、不是草稿。

