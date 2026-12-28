---
schema: document
description: SaaS 模板工程治理的长期模型、检查分层与实施边界
---

# 工程治理

> [文档地图](../README.md)

本体系服务于由人和不同 AI Agent 共同扩展的 SaaS 模板：把容易遗忘、容易绕过的工程约束变成可执行反馈，并保留每条规则的业务理由和能力边界。2026-11-01 用户授权 `dblint-genove` 作为主控推进研究、设计、实现和领域任务分派；持续维护入口为本文。

## 模型与责任

```mermaid
flowchart LR
  Requirement[风险与工程约束] --> Rule[有依据的规则]
  Rule --> Static[类型与静态检查]
  Rule --> Consistency[生成与集合一致性]
  Rule --> Behavior[行为与性能验证]
  Static --> Local[本地统一入口]
  Consistency --> Local
  Behavior --> Local
  Local --> Delivery[交付检查复用相同命令]
```

| 概念 | 含义 |
| --- | --- |
| 规则 | 有拥有者、治理目的、精确检查对象和明确能力边界的约束 |
| 执行绑定 | 实现该约束的类型、Lint、脚本或测试；一个业务规则只有一个权威来源 |
| 诊断 | 规则标识、文件/操作位置、违规原因、推荐入口或修复命令 |
| 例外 | 有具体技术理由和适用范围的局部豁免；不可扩成全目录逃生口 |
| 证据 | 实际运行的命令、结果和环境；测试定义存在不等于行为已经验证 |
| 研究候选 | 尚未完成适配和有效性验证的工具或规则，不代表已经启用 |

## 检查分层

| 层 | 适合检查 | 当前基础 |
| --- | --- | --- |
| 类型 | 请求/结果、翻译键、权限策略必填字段 | TypeScript、oRPC、Zod |
| AST / 样式 | 局部危险写法、硬编码 UI 文案、样式使用 | Oxlint type-aware、项目插件、Stylelint |
| 架构 | 依赖方向、公开入口、内部导入和代码归属 | 本轮设计并逐步落实；不以目录名证明封装 |
| 一致性 | 契约/生成物、locale、配置示例、发现集合 | `check:clients`、catalog tests、`config:check` |
| 行为 | 跨主体授权、查询成本、幂等和失败状态 | Vitest、本地 D1/KV/Queue integration |
| 构建 | Worker、RSC、浏览器/服务端边界和产物 | Vinext、现有构建与场景检查 |

## 主题与权威入口

| 主题 | 本体系入口 | 实现/既有拥有者 |
| --- | --- | --- |
| 来源与工具选型 | [研究资料](research.md) | 官方文档及实际版本约束 |
| 规则目录和生命周期 | [规则说明](rules.md) | 已注册规则的原生声明 |
| 代码、设计系统与通用规则 | [代码质量](code-quality.md) | `.oxlintrc.json`、`stylelint.config.mjs`、原设计系统文档 |
| 生成一致性与本地入口 | [一致性设计](consistency.md) | `packages/tooling/src/codegen/generate-api-clients.mjs`、`package.json` |
| 文案与翻译 | [i18n](i18n.md) | `packages/i18n/`、对应 AST 规则 |
| 组件、布局与局部样式 | [组件结构](component-structure.md) | `packages/saas-client/src/components/`、所属页面 `_components/` 与 `_layouts/` |
| Storybook 场景设计与质量 | [组件场景](component-stories.md) | 组件拥有者的真实实现、stories 与 `.storybook/` 宿主 |
| 项目目录与文件归属 | [项目结构](../development/structure.md) | 工程工具、配置、内容、领域与执行记录 |
| 模块、接口与目录 | [架构](architecture.md) | 本地导入约束；领域原生 contracts 保持权威 |
| 目录规模、文件粒度与 README | [结构治理](structure.md) | 原生 max-lines、目录统计和新增目录 README 门控 |
| README 编写与阅读导航 | [编写指引](readme-authoring.md) | 职责、模块关系、直属结构与渐进披露 |
| 公开入口与模块导入方案 | [模块设计](module-design.md) | 契约先行的逻辑模块、纯导出 index、按需实例；应用 API 与渐进结构指导；Notifications 边界试点接收中 |
| 查询、索引与迁移 | [数据库](database.md) | `apps/<id>/db/` 与领域 storage schema、真实查询构造和本地 D1 |
| 授权与数据暴露 | [安全](security.md) | 现有 API/service guard 与独立授权场景 |

各主题文档由对应领域任务创建并维护。新规则先查找既有规则和工具；已有检查通过统一入口复用。产品领域文档继续拥有业务权限、查询和状态语义，本体系引用其约束，不复制业务判断。

本地调用：`pnpm run verify:fast` 执行 lint、类型和配置一致性；`pnpm run verify` 再执行单元测试、客户端漂移/构建/消费测试和选定治理 integration。`pnpm run check:governance` 可独立检查规则说明，`pnpm run test:governance` 可独立验证真实 D1 与授权场景。检查失败会保留非零退出；生成与修复仍是显式操作。

门控的截止时间、运行状态、同一工作区排他和进程回收由[执行入口](../../scripts/checks/README.md)提供；超时124、占用75都代表未通过。[排查任务](../../.controller/engineering-governance/tasks/check-runtime.md)保留本次卡顿依据和实际验证。

## 实施与当前支持

长期方向见[路线图](../../.controller/engineering-governance/roadmap.md)，本次已选变更见[提案](../../.controller/engineering-governance/proposal.md)，实际阶段、验收与未完成事项见[交付](../../.controller/engineering-governance/delivery.md)。此处不复制任务状态。初始盘点确认已有生成、翻译目录及部分权限检查，但不能据此宣称全仓检查通过或所有越权/查询风险已覆盖。

后续已选[文案与模块边界方案](../../.controller/engineering-governance/proposal-depth.md)及[第二阶段交付](../../.controller/engineering-governance/delivery-depth.md)：产品源码的硬编码文案规则升级为 error，基础组件通过必需文案 props 接收 locale 结果；设计系统组件禁止直接依赖领域层；API 输入上限检查从原生契约自动发现。精确能力仍由主题文档和原生声明拥有，历史全仓失败与当前验收分别保存。

用户随后明确[模块设计](module-design.md)原则：逻辑模块的 index 只导入/导出、contracts 定义接口/类型与公共协议值、实现依约，实例按需由应用组合；纯工具同样统一入口，页面/浏览器组件不强制。应用 API 按原生 oRPC/Zod 组织，小模块先用语义文件，按实际复杂度演化。Notifications 保持一个模块试点，三条公开边界规则已接入根配置，公开签名类型误报已修复并通过聚焦回归；另条实现线的工厂/端口/应用组装由[模块原生说明](../../packages/saas-server/src/modules/notifications/README.md)维护，不能将其完整运行时验收并入本批规则证据。[结构治理](structure.md)已启用目录规模/碎片化和文件长度 warning，README 按新增门控、存量告警逐步收敛。

除命名之外的后续范围已按实际支持与缺口整理到[剩余工作与优先级](../../.controller/engineering-governance/roadmap.md#除命名之外的剩余范围)：模块试点、关键查询、对象级授权及固定范围验收优先，随后补自动发现、文案接收点、运行时资源约束和规则质量。完成两轮基础交付不等于整个治理体系已完成。

依赖关系、数据库变更影响与接口/文档联动的背景、候选试点和待决问题见[变更治理草案](../../.controller/engineering-governance/proposal-change-impact.md)，已接入路线图 backlog；本轮仅研究规划，未新增门禁。

用户已授权分派推进[本批实施增量](../../.controller/engineering-governance/enforcement/proposal.md)。静态公开页发现已覆盖 Vinext 默认的四种 page 扩展名，真实新增/删除文件及非空拒绝由原有 unit 入口收集。Teams 两个生产邀请查询的真实 D1 结果、索引范围与读取预算已实现并接入 `test:governance`，精确 fixture 和容量限制见[数据库主题](database.md)。Notifications 单模块入口/契约边界及既有导出检查的兼容修复已回交；当前并发运行时改造衔接、集中验证与最终接收由[主控](../../.controller/engineering-governance/controller.md)及[交付](../../.controller/engineering-governance/enforcement/delivery.md)拥有，领域通过不代表全仓已通过。

优先实现确定性高、反馈快的约束。启发式发现先作为有明确范围的告警；每项候选要写清楚转为报错所需的误报处理和覆盖条件。性能预算按实际查询用途设定，不用统一分数代替证据。所有规则必须支持模板 fork 改名、域名、locale 和 feature flags。
