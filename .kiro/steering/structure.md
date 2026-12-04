# Structure — mekit AI

## 当前骨架

```
.
├── README.md
├── LICENSE            # MIT
├── .gitignore         # node_modules / dist
├── index.html         # 中文 UI 壳
├── vite.config.js     # base './'，输出 dist
├── package.json       # three + vite，test 用 node --test
├── public/            # 静态资源（暂空）
├── src/
│   ├── main.js        # UI 状态机：生成 / 追改 / 料单 / 复制 / 换回
│   ├── viewer.js      # createViewer：Three.js 结构渲染 + OrbitControls
│   ├── style.css      # 浅色产品工具风
│   ├── spec.js        # StructureSpec：常量 / normalize / validate / complete / dims / specToEngineConfig
│   ├── rules.js       # parsePrompt / applyRefine / PRESET_PROMPTS（纯函数）
│   ├── bom.js         # computeQuantities / buildBom / bomToText（纯函数）
│   ├── agent.js       # generateSpec / parseAiSpec / ruleFallback / errorText（OpenRouter 直连）
│   └── alu/           # vendored 引擎（MIT，源自 alu-extrusion-configurator）
│       ├── buildShelf.js   # 参数化装配 + computeShelfStats（算料唯一数据源）
│       ├── product.js      # 配置、型材系列、配色、下料模型
│       ├── profiles.js     # T 槽截面工厂
│       ├── materials.js    # 材质工厂
│       └── joints.js       # 角件 / 螺栓几何
├── test/              # node --test：spec / rules / bom / agent / alu
└── .kiro/
    ├── steering/      # product.md / tech.md / structure.md（本文件）
    ├── hooks/         # test-on-save.json
    └── specs/
        └── mekit-ai/  # requirements.md / design.md / tasks.md
```

## 模块划分

- `spec.js` 是唯一契约：StructureSpec JSON 的形状、取值范围、引擎映射。
- `rules.js` / `agent.js` 只生产 StructureSpec，不碰 Three.js。
- `viewer.js` 只消费 StructureSpec（经 specToEngineConfig 转引擎配置），不解析自然语言。
- `bom.js` 只消费 StructureSpec + computeShelfStats，不碰 DOM。
- `main.js` 是唯一碰 DOM 的模块，负责把四方接起来。

