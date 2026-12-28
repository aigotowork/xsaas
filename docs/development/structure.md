---
schema: document
description: 多应用工作区的源码归属、组合边界与开发入口
status: active
owner: workspace
last_updated: 2026-11-07
---

# 项目结构与职责

> [文档地图](../README.md) · [组合架构](application-composition/README.md) · [任务配方](task-recipes.md)

工作区以应用和共享能力组织。`apps/<id>` 是独立应用，持有产品配置、商业定义、内容、数据历史与部署入口；`packages` 持有同一份 SaaS 实现。当前应用为 `starter`、`example` 与 `fieldnotes`，各自的范围见 [apps/README](../../apps/README.md)。

```text
apps/<id>/
  config/                 品牌、能力选择、语言和产品配置
  host/                   Next/Vinext 页面、Worker 与 Wrangler
  client/                 产品 React SPA 与独立 Vite 入口
  admin/                  产品 Admin 组合与独立 Vite 入口
  server/                 应用服务组合及业务扩展
  db/                     最终 schema、完整迁移历史与种子
  catalog/                不可变商业定义
  catalog-bindings/       供应商绑定
  catalog-content/        商业说明的多语言内容
  content/                可发布文章与产品文档
  public/                 产品静态资源
  messages/               产品消息资源
  generated/              契约和消息的机器派生产物
  clients/                本应用 public/admin SDK 与 CLI
  tests/                  真实产品旅程与应用 fixture
packages/
  saas-server/            领域服务、存储、操作契约与 HTTP/MCP
  saas-client/            通用 React 客户端功能与 HTTP 反馈
  saas-admin/             可组合管理功能与管理壳
  ui/                     视觉原语、主题、图标与编辑器
  i18n/                   无框架翻译运行时与 React provider
  saas-vinext/            RSC、Actions、路由与宿主适配
  saas-cloudflare/        Worker、bindings、缓存与事件适配
  tooling/                应用目标、生成、setup 与构建机制
  cli-runtime/            Node CLI 公共运行时
scripts/checks/           统一检查监督、队列与薄编排
tools/                    独立工作台、检查工具和开发观察
tests/                    跨包契约及真实平台集成
docs/                     基座架构、领域设计与工程说明
.controller/              执行、交接与验证证据
```

## 依赖与唯一事实来源

应用选择并组合共享能力，包不硬编码 starter 的物理路径。`@xsaas/<package>/...` 指向源码包，`@xsaas/app/...` 由工具链绑定到显式目标应用。该组合投影不允许浏览器读取秘密、共享包依赖具体产品，或将当前用户、租户与数据库会话保存到全局变量。

| 事实 | 唯一拥有者 |
| --- | --- |
| 业务规则、生命周期与条件写入 | saas-server 的领域 service/repository |
| 操作身份、输入输出与准入 | 原生操作契约；各传输与消费者由其派生 |
| 产品身份、能力选择与商业定义 | 所选应用的 config/catalog |
| 纯 React screens、交互与 HTTP 反馈 | saas-client/saas-admin |
| Next API、RSC 与页面失效 | saas-vinext |
| Cloudflare I/O、事件与资源作用域 | saas-cloudflare |
| 应用路径、生成位置与输出 | tooling 的显式应用上下文 |
| 检查发现与执行资源 | 根配置、scripts/checks 和 CI |

领域值、schema、repository 与服务共置；纯声明可供浏览器消费，D1/Stripe/Worker 实现保持 server-only。应用数据库历史保持完整，不按共享模块拆散、重排或重建。

## 根配置与应用配置

根 package、pnpm workspace/lock、TypeScript、Vitest、lint 与格式入口负责工程编排。Vite、Next、Wrangler、Worker、环境说明及生成的 Worker 类型属于应用 host；Drizzle 入口属于应用 db。命令选择同一个应用，不通过 cwd 或第一份资源猜测目标。

Worker 类型继续从所选 Wrangler 生成。目录迁移不授权生成 SQL、清库、替换线上资源、部署或发布。维护工具在 packages/tooling 或 tools，任务目录不承担日常命令实现。

## 从改动找到拥有者

| 改动 | 路径 |
| --- | --- |
| 新建产品 | [apps 规则](../../apps/AGENTS.md) → 应用输入与共享能力组合 |
| 修改通用能力 | [packages 规则](../../packages/AGENTS.md) → 领域契约与实现 |
| 发布文章 | 所选应用 `apps/<id>/content/`（示例：[starter 内容](../../apps/starter/content/README.md)） → 共享读取/MDX 编译 |
| 扩展 API、MCP、Action 或浏览器 HTTP | 同一原生契约与 procedure → 所选应用生成消费者 |
| 检查行为 | [统一检查入口](../../scripts/checks/README.md) → 原场景、真实 host 与断言 |

结构治理和模块细节见 [结构治理](../engineering-governance/structure.md)与 [模块设计](../engineering-governance/module-design.md)。多应用迁移的历史映射保留在 [迁移映射](../../.controller/application-composition/xsaasr-1/file-map.json)，属于历史证据。
