# mekit AI — 一句话，生成能下单的铝型材结构

说一句话（中文优先），拿到一个能下单的铝型材结构：Three.js 3D 预览 + 真实料单（零件、数量、总重量、参考估价），还能用大白话追改（“再高点”“便宜点”“承重再大点”）。

## 界面

![主界面：咖啡馆靠墙书架 3D 预览](docs/screenshots/shot-1-main.svg)

![真实料单：下料、五金、总重与参考估价](docs/screenshots/shot-2-bom.svg)

![仓库储物架预设：一句话换方案](docs/screenshots/shot-3-warehouse.svg)

## 解决什么场景

现在的 mekit 配置器得懂型材、跨度、连接件才玩得转。开小店的、搞展陈的、家里想打个架子的人根本用不了。mekit AI 把门槛从“懂零件”降到“说得出需求”：

- 咖啡馆靠墙书架，3 米宽，高 2 米，黑色 → 3D 结构 + 料单 + 参考价
- 仓库储物架，每层承重 200 公斤 → 大跨、承重取向的货架方案
- 展会用的展架，亚克力层板 → 轻、显眼的展示结构
- 家用书架，1.8 米宽 → 摆进书房的尺寸

没 OpenRouter key 也能玩：中文关键词解析直接生成确定性结构；离线追改也照常用。

## 怎么跑

```bash
npm install
npm run dev      # 本地开发
npm test         # node --test，覆盖规格校验、规则兜底、料单数学、AI 解析
npm run build    # 生成 dist/
npm run preview  # 本地预览构建产物
```

AI 生成：页面里粘贴自己的 OpenRouter API key（只存本机浏览器 localStorage，不进代码和仓库），默认模型 `openai/gpt-4o-mini`。不填 key 时 AI 生成会提示并用规则方案兜底；只有真实模型返回才标“AI 生成”。

## 部署

纯静态站：`npm run build` 生成 `dist/`，托管到任意静态平台即可（Vercel / Cloudflare Pages / Netlify / GitHub Pages：构建命令 `npm run build`，输出目录 `dist`）。

## 结构类型

| 类型 | 触发词（示例） | 特点 |
|---|---|---|
| 置物架 | 书架、架子 | 通用，多层层板 + 背板 |
| 仓储货架 | 仓库、储物、重型 | 大跨、承重取向、无背板 |
| 展架 | 展会、展示、海报 | 亚克力层板、无背板 |
| 工作台 | 工作台、桌子、操作台 | 2 层、顶层为台面 |

## 料单与估价说明

料单由铝型材装配的几何数据直接推导（算料单、五金、重量与 3D 渲染同源）。**价格是参考估价，不是真实报价**；承重是估算值（参考），不是承重保证。下料与采购请以供应商确认的图纸为准。

## 组件来源

以下组件复用自作者早期作品：

- **铝型材引擎**（`src/alu/`：buildShelf.js、profiles.js、materials.js、joints.js、product.js，MIT）：复用自 [zhoushimiaov/alu-extrusion-configurator](https://github.com/zhoushimiaov/alu-extrusion-configurator)（铝型材参数化配置器 mekit，2026-09-15 创建）。本应用是新建的完整应用，引擎只作为其 3D 装配与算料的底层组件。唯一改动：`product.js` 里跨/层下限由 2 改为 1，以支持单跨单层结构（几何装配本身支持，仅放宽钳制范围）。
- **AI 直连层模式**（`src/agent.js` 的 OpenRouter 直连、严格 JSON、校验后才进 3D、失败规则兜底）：模式源自同一作者的早期作品 interior-design-deco-switch（室内方案生成）；本应用的规格生成（结构类型、尺寸、承重）为新写逻辑。

## Kiro 使用

spec-driven 开发：`.kiro/specs/mekit-ai/`（requirements / design / tasks）+ `.kiro/steering/`（product / tech / structure）+ `test-on-save` hook（保存源码后自动跑 `npm test`）。

## License

MIT（见 LICENSE）。
