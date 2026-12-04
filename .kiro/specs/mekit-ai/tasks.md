# Tasks — mekit AI

> 状态：[TODO] / [IN_PROGRESS] / [DONE]。主链路优先：先跑通一句话 → 3D + 料单，再补追改和打磨。

## 第一阶段 — 主链路 [DONE]（2026-12-01 晚）

- [DONE] 搭架子：package.json / vite.config.js / .gitignore / LICENSE（MIT）；vendored src/alu/*（5 文件，头注已改为 mekit-ai）；test/alu.test.js 通过（4/4）
- [DONE] spec/rules/bom：StructureSpec 契约、中文关键词解析、料单与估价（负责人：核心逻辑组）
- [DONE] agent.js：OpenRouter 直连 + 严格 JSON 解析 + 规则兜底（负责人：AI 层组）
- [DONE] viewer/main/index/style：3D 渲染 + 中文 UI + 料单面板（负责人：界面组）
- [DONE] 联调：npm test 50/50 通过、npm run build 通过、vite preview 本地 200、页面检查（首屏出 3D + 料单）；联调修了 2 个问题：① vendored 引擎 LIMITS 跨/层下限 2→1（支持单跨单层，已在 README 披露）；② 规则解析加承重收窄（仓库预设 200kg 要求时跨宽 1.0m→0.67m，估算承重 55kg→120kg）
- [DONE] .kiro 文档填实（steering / requirements / design / tasks，本文件）+ README（含复用披露）

## 第二阶段 — 追改与打磨 [DONE]（规则层已验，浏览器实测待用户）

- [DONE] 大白话追改三方向（高 / 便宜 / 承重）联调：规则改法已用 node 验过（“再高点”层数 4→5、“便宜点”2040→2020、“承重再大点”跨数 4→5 总宽不变）；AI 生成后的改法走同一 applyRefine
- [DONE] 4 条预设示例逐条点过（node 烟雾）：咖啡馆书架 shelf 5跨×4层 3.00×1.85m 104.1kg ¥8641；仓库架 rack 6跨×4层 4.02×1.85m 122.4kg ¥9624 估算承重 120kg（要求 200kg，未够到，如实显示）；展架 display 4跨×5层 2.00×2.30m 74.4kg ¥4562；家用书架 shelf 3跨×4层 1.80×1.85m 61.4kg ¥4838
- [TODO] 无 key 全流程走一遍（规则生成 → 追改 → 复制料单）——需浏览器实测
- [TODO] 有 key 时 AI 生成走一遍（坏 JSON / 超时兜底也看一眼状态栏提示）——需浏览器实测

## 第三阶段 — 交稿准备（12-03 晚前本地可用；12-05 06:00 前交）

- [TODO] 自测清单：首屏 3 秒可见、旋转缩放流畅、料单数字自洽（重量/价格/零件数）
- [TODO] 录 60–90 秒演示（主链路 + 一次追改 + 复制料单）
- [TODO] Devpost 草稿更新：标题/简介/仓库链接/演示链接/视频（design.md 末尾有草稿）
- [TODO] GitHub 建仓 + 推送 + Pages（由主 agent 接手，不在本仓库内做）

