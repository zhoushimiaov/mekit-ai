# Requirements — mekit AI

> 2026-12-01 为 Kiroween 2026 新建。V1 切片：主链路（一句话 → 3D + 料单）先跑通，再补追改和打磨。本地版 2026-12-03 晚可用，2026-12-05 06:00（北京时间）前在 Devpost 交完。

## V1 切片（一句话）

一个单页 Web 应用：用户说一句话（中文优先），系统生成一个铝型材参数化结构方案，用 Three.js 渲染 3D 预览，同时给出真实料单（零件、数量、总重量、参考估价），用户能用大白话追改。没 key 没网也能玩。

## User Story 1 — 一句话生成结构

- 作为开小店的用户，我想要说一句话就拿到一个能用的架子方案，以便不用学型材、跨度、连接件。

### Acceptance Criteria

- WHEN 用户输入一句话并提交 THE SYSTEM SHALL 生成一份完整 StructureSpec（类型、跨数、层数、单跨宽、型材系列、颜色、层板、背板、每层承重要求齐全），缺项时由规则引擎补齐，不交半成品。
- WHEN 用户没有填 OpenRouter key THE SYSTEM SHALL 用中文关键词解析生成确定性结构，不报错、不弹登录。
- WHEN 用户点了 4 个预设示例之一 THE SYSTEM SHALL 直接按该示例生成，不用用户再打字。

## User Story 2 — 结构类型覆盖

- 作为用户，我想要置物架、仓储货架、展架、工作台四种结构都能一句话生成，以便不同场景都用得上。

### Acceptance Criteria

- WHEN 需求提到仓库/储物/重型 THE SYSTEM SHALL 生成仓储货架（大跨、承重取向、无背板）。
- WHEN 需求提到展会/展示/海报 THE SYSTEM SHALL 生成展架（亚克力层板、无背板）。
- WHEN 需求提到工作台/桌子/操作台 THE SYSTEM SHALL 生成工作台（2 层、顶层为台面）。
- WHEN 需求没提明确类型 THE SYSTEM SHALL 默认生成置物架。

## User Story 3 — 3D 预览

- 作为用户，我想要直接看到结构的 3D 样子和尺寸，以便判断放不放得下、好不好看。

### Acceptance Criteria

- WHEN 方案生成 THE SYSTEM SHALL 用 WebGL（Three.js + vendored 铝型材引擎）渲染真实结构：型材拉伸截面、角件、层板，不是示意方块。
- WHEN 用户拖动 THE SYSTEM SHALL 支持旋转视角与缩放。
- WHEN 方案切换 THE SYSTEM SHALL 在视图下方显示当前结构的宽 × 高 × 深。

## User Story 4 — 真实料单

- 作为用户，我想要一份能照着买的料单，以便知道要多少零件、多重、多少钱。

### Acceptance Criteria

- WHEN 方案生成 THE SYSTEM SHALL 给出算料单（型材规格 × 下料长度 × 数量）、五金清单、总重量、零件总数。
- WHEN 显示价格 THE SYSTEM SHALL 标明是参考估价、不是真实报价。
- WHEN 显示承重 THE SYSTEM SHALL 标明是估算值（参考）。
- WHEN 用户点“复制料单” THE SYSTEM SHALL 把纯文本料单复制到剪贴板。

## User Story 5 — 大白话追改

- 作为用户，我想要说“再高点”“便宜点”“承重再大点”就改方案，以便不用重新描述整个需求。

### Acceptance Criteria

- WHEN 用户输入追改句 THE SYSTEM SHALL 至少支持高度、价格、承重三个方向的调整，并说明改了什么（如“层数 4 → 5，高度 1.85m → 2.30m”）。
- WHEN 追改句没有可识别的方向 THE SYSTEM SHALL 不改结构，并提示可试的方向。
- WHEN 离线（无 key） THE SYSTEM SHALL 追改照常用（规则改法）。

## User Story 6 — AI 生成诚实规则

- 作为用户，我想要分得清哪些是 AI 生成的、哪些是规则兜底的，以便不被假 AI 忽悠。

### Acceptance Criteria

- WHEN 方案来自真实模型返回 THE SYSTEM SHALL 标注“AI 生成”。
- WHEN AI 失败（无 key、无网络、超时、坏 JSON、HTTP 错误） THE SYSTEM SHALL 明确提示原因，并切到规则方案、标注“规则”。
- WHEN 模型返回的 JSON 字段不合法或缺失 THE SYSTEM SHALL 拒绝该次生成、不把坏方案刷进 3D 视图。
- WHEN 用户粘贴 OpenRouter key THE SYSTEM SHALL 只存本机浏览器 localStorage，不进代码、不进仓库。

## User Story 7 — 交稿就绪

- 作为参赛者，我想要仓库与 Devpost 草稿在截止前对得上，以便 2026-12-05 06:00（北京时间）前交完。

### Acceptance Criteria

- WHEN 交稿时 THE SYSTEM SHALL 满足：仓库根目录含 `/.kiro`、项目为提交期内新建（2026-12-01 起）、公开仓库、MIT license、README 写明运行方式、部署方式与复用披露。
- WHEN 用户在 Devpost 填写 THE SYSTEM SHALL 提供可直接粘贴的项目简介与演示链接（见 design.md 末尾）。

## Out of Scope（明确不做，进 Deferred）

- 真实下单、支付、真实报价、供应商对接
- 账号、登录、云端保存方案
- 多结构组合、异形结构、上传照片或图纸
- LLM 流式生成（V1 只做一次整包生成）
