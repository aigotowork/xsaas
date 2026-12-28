---
schema: document
status: draft
description: Evidence and recommendations from the SaaS template directory and context review
links: [ ../module-design.md, ../../README.md, ../../../content/README.md ]
---

# SaaS 模板目录与上下文审视

2026-11-03。用户希望后续产品能快速复用模板，要求审视目录、文件命名、上下文入口，以及根目录 `content/` 的位置。本记录保留初次审视时的事实；用户随后已授权实施。当前迁移、检查和剩余问题见[结构整理任务](../../../.controller/engineering-governance/tasks/template-structure.md)；下文旧路径用于说明问题起点。

## 范围与方法

- 盘点根目录、`src`、内容、文档、脚本、工具和 workspace；读取代表性原生声明、构建插件、模块说明及真实调用。
- 跟踪内容的配置→构建→运行时读取，以及领域契约→应用装配→入口的职责关系；抽样检查业务规则的物理归属。
- 检查根 README、AGENTS、START-HERE、文档地图和内容说明中的本地 Markdown 目标；没有做全部文档或代码的逐行审计。
- 工作区存在大量并行修改，结论描述读取时的源码快照；草案、历史执行结果和当前实现分别判断。未审计支付、授权或运行时正确性。

## 已确认的职责关系

```mermaid
flowchart LR
  Entry[页面 / Action / Worker] --> Composition[src/application: 装配]
  Composition --> Domains[src/lib: 领域能力与实现]
  Composition --> Adapters[存储和供应商适配器]
  Operations[src/contracts: 调用契约] --> Generated[生成 Action / OpenAPI / SDK / CLI]
  ContentConfig[content.config.ts: 来源拓扑] --> Compiler[tools/content: 构建期编译]
  Articles[content/: 文章与产品文档] --> Compiler
  Compiler --> Files[编译产物]
  Files --> Reading[packages/saas-server/src/modules/content: 统一读取]
  CMS[CMS: 内容管理与存储] --> Reading
```

这是职责/使用关系图，不是完整 import 图。领域装配与 API/MCP/Action 的边界已有明确说明，应保留；不能把多个传输入口直接视作重复业务实现。

## 发现与建议

### 1. 文档入口尚未形成可靠闭环，优先修复

`docs/README.md` 中有 17 处链接指向 9 个不存在的目标：

| 缺失目标，相对 docs/ | 引用位置 |
| --- | --- |
| `development/customization.md` | 第 12 行 |
| `i18n/README.md` | 第 12、50 行 |
| `identity/README.md` | 第 13、16、39 行 |
| `billing/README.md` | 第 14、40 行 |
| `api/README.md` | 第 15、41 行 |
| `data/README.md` | 第 18、48 行 |
| `runtime/README.md` | 第 18、49 行 |
| `development/README.md` | 第 19、51 行 |
| `development/testing.md` | 第 19 行 |

新增的 `START-HERE.md` 已把初始化目标分流，但当前根 `README.md` 尚未链接它或文档地图；根 README 仍同时承载长篇能力清单、操作细节和定制步骤。

建议先修复入口目标，再让 README 负责概览与分流，领域入口解释边界，专题说明操作，源码维护精确契约。新增入口必须能走到实际资料，而非只有预期结构。

### 2. 业务职责仍隐藏在通用技术目录中

`src/utils` 有 109 个直接文件，其中 39 个测试、70 个其他文件。数量仅用于定位；具体问题是不同职责混放：

- `entitlements.ts` 决定付费权益、订阅状态与到期宽限，是计费规则。
- `team-subscription.ts` 获取 D1、更新团队订阅并协调 Stripe，是领域工作流与适配。
- `team-auth.ts` 检查实时成员权限与 bearer audience，是身份/团队授权适配。
- `stripe-webhook-handler.ts` 分发订阅事件，是支付入口或供应商适配。
- `csv.ts`、`escape-regexp.ts`、`map-in-batches.ts` 才属于通用工具。

CMS 的状态声明在 `apps/starter/host/src/app/enums.ts`，类型在 `src/types/cms.ts`，校验在 `src/schemas/cms-entry.schema.ts`，服务在 `packages/saas-server/src/modules/cms`，配置在根 `cms.config.ts`。类型和 schema 都反向引用 `@xsaas/app/host/src/app/enums`。目录名称不能直接说明哪个模块拥有 CMS 的规则。

建议沿现有模块设计渐进收敛：规则归领域，框架会话/页面适配归应用边界，供应商逻辑归对应适配器，工具目录保留通用能力。共享输入 schema 可继续保留现有 `src/schemas` 家，但按领域分组；operation 契约继续由现有契约根拥有。不另建一套平行 schema 或所有模块必有的空目录。

### 3. 工程工具与执行记录的边界存在实际交叉

`package.json` 的 `design-system:guides` 和 `design-system:guides:check` 直接运行 `.controller/design-system-components/tools/generate.mjs`；后者还是 `lint` 的必经检查。`.controller` 因此既是任务/执行记录，又是当前工程工具的源码依赖。

建议把仍被日常命令使用的生成器放到稳定的 `tools` 所属目录；`scripts` 保留命令入口与编排，`.controller` 保留任务和证据。当前不能把 `.controller` 整体当作历史资料移除。

`tools/design-system-workbench` 还有真实 Vite/React 工具、原型、任务和验证资料。它有独立用途，但应明确当前可维护工具入口与探索/历史材料的关系；没有必要仅为整理而新增 npm workspace。

### 4. Agent 上下文包含未适配的其他项目指引

`.agent-guides/local/AGENTS.md` 仍以 `my-harness project rules` 开头，并导航到不存在的 `harness/AGENTS.md`、`apps/agents/AGENTS.md` 和 `.cliwrap/AGENTS.md`。它还推荐 `.tools/`，而当前工程主要使用 `scripts/` 与 `tools/`。

建议本地指引只保留本项目适用规则和可达入口；通用方法继续按场景选读。以“新产品增加一个业务能力”为实际路径验证上下文，而非仅验证 Markdown 格式。模板维护过程中的历史状态和个人协作工具不应自动成为每个派生产品的必读上下文。

### 5. 根目录需要分类，而非统一搬家

当前根目录有 32 个已跟踪且仍存在的文件，另有新增入口、忽略的本地文件和生成物。应区分：

| 类别 | 代表文件 | 建议 |
| --- | --- | --- |
| 项目入口 | README、START-HERE、AGENTS、LICENSE | 保留；明确各自职责 |
| 包管理与工具配置 | package、pnpm、tsconfig、Vite、Next、Wrangler、Drizzle、components、lint、Vitest 配置 | 默认保留工具约定位置；测试配置虽可通过显式路径集中，但收益低于修复业务归属 |
| 项目自有配置 | cms.config.ts、content.config.ts | 可在后续统一项目配置位置；迁移必须同步构建、应用与工具引用 |
| 历史方案 | cms-plan.md | 归还所属领域历史记录，并指向当前 CMS 设计；其示例 `src/cms/config` 不是当前模块路径 |
| 类型与构建产物 | worker-configuration.d.ts、next-env.d.ts、tsbuildinfo、dist、本地缓存 | 标明生成命令、编辑边界和版本控制策略；遵循现有生成流程，不手改生成文件 |

`next.config.ts` 当前有真实 Next API 配置，不能因使用 Vinext 就判为遗留物。`.eslintrc` 是否仍有消费者需要单独确认；lint 当前使用 Oxlint，这只是清理候选。

### 6. 产品定制入口与内部规则边界还不够直观

品牌和 API key 前缀在 `apps/starter/config/constants.ts`，工作区模式在 `apps/starter/config/constants/workspaces.ts`，环境配置在 `apps/starter/config`，商品定义、供应商绑定与说明分别在 `apps/starter/catalog*`，生成消费者身份在 `packages/client.config.json`。根 constants 同时包含品牌、协议路径、权限数量上限和输入限制。

这些设置的生效时机和安全语义本来就不同，不能合并成一个万能 config。建议给使用模板的人一张简短定制地图：产品身份、编译时能力、运行时开关、部署凭据、商业定义分别到哪里修改；随后再把明确的内部领域规则归还其拥有者。现有 typed configuration 和目录不可变版本语义应保留。

## content 的位置：保留根目录合理

`content/` 是产品文章源，`packages/saas-server/src/modules/content` 是内容读取实现，根 `docs/` 是工程文档，`apps/starter/catalog-content` 是商品说明。这些都叫“内容”，但生命周期、消费者与规则不同。

`content/README.md` 已说明文章在 Vite 构建期编译，Worker 不扫描文件。当前 `content.config.ts` 只启用 CMS，仓库示例是草稿，不会因出现在该目录就发布。

`tools/content/paths.ts` 第 9、15 行明确禁止将 `src`、工程 `docs`、工具、测试和执行记录设为 MDX 来源根。这是本项目主动的发布边界，不是 Next/Vite 的普遍限制。技术上可以设计支持 `src/content`，但不能只移动目录；必须同步来源校验、配置、开发监听、构建和说明，且应继续防止工程资料被当作发布内容。

建议继续使用根 `content/`，把“站点内容源”的含义在入口写清楚。

## 建议实施顺序与验收

1. 修复文档入口和本地 Agent 指引，解释根目录分类，归档旧方案。验收：从 README 走通初始化、内容发布、功能扩展三个路径。
2. 将日常工具移出执行记录目录。验收：原命令与生成检查仍工作，归档任务不再影响工具执行。
3. 选一个真实领域，收回 utils/constants/app 下的相关职责，保持原生契约与权限语义。验收：领域消费者无需定位通用目录中的隐藏业务规则；按 AGENTS 运行匹配的代码、集成和旅程检查。
4. 根据实际定制路径决定项目配置是否收拢。不以减少文件数量为唯一理由改根目录、拆 workspace 或批量更名 `src/lib`。

## 验证状态

- 已执行目录盘点、配置/调用静态核对和五份入口文档本地链接检查；缺失目标只出现在本次检查的文档地图中。
- 未改产品代码，未执行 lint、typecheck、单元、集成、浏览器测试或构建；本记录不证明运行时行为。
- 已运行 `pnpx fallow audit`：86.97 秒，退出 1；报告 dead code 585 项、复杂度 648 项、重复代码 101 组、diff risk 42 项。日志在 `/tmp/xsaas-template-structure-fallow-20261103.log`。
- 该审计比较相对 `origin/feat/project-setup` 的 merge-base `9edc40300464`，覆盖 5346 个变更文件，并在 gate 中排除 77 个 inherited findings；它不是本轮单份文档的增量结果，报告数字也不能直接证明每项都是缺陷。未运行自动修复或删除工具认为未使用的公开能力。
