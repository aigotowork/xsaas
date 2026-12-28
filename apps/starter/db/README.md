---
schema: document
description: Starter database selection, metadata, immutable migration history and local tooling inputs
status: active
owner: starter application
last_updated: 2026-11-07
---

# Starter 数据库

本目录拥有 starter 的 schema 选择、字段字典、迁移历史和本地种子。[schema.ts](schema.ts) 导出共享领域的唯一表声明与基础关系组合；表声明不会在另一应用中复制一份。

| 入口 | 职责 |
| --- | --- |
| [schema.ts](schema.ts) | 选择共享 [基础 schema](../../../packages/saas-server/src/runtime/storage/schema.ts)，保留既有表名、列、默认值、索引、FK 和关系 |
| [drizzle.config.ts](drizzle.config.ts) | 显式选择 starter 应用上下文；原生生成命令以 databaseRoot 为 cwd 读取 `./schema.ts`，history 仍取绝对 migrationRoot，并在同一 localStateRoot 的 `v3/d1` 查找本地 D1 |
| [dictionary](dictionary/README.md) | 本应用多语言字段说明与源码位置，结构从实际 schema 派生 |
| [migrations](migrations/README.md) | 保留已经应用的 SQL、snapshot 与 journal |
| [seed.sql](seed.sql) | 本地开发与浏览器 fixture 的种子 |
| [relations.test.ts](relations.test.ts)、[seed-contract.test.ts](seed-contract.test.ts) | 关系/FK 覆盖、SQLite 名称、基础声明身份和种子行为 |

基础 schema 聚合原生领域的 storage 声明：Identity、Account、Teams、Billing、API keys、OAuth、CMS、Scheduler、Configuration、Analytics、Email、Feedback、Notifications 和 Promotion。共享 [storage 导航](../../../packages/saas-server/src/runtime/storage/README.md) 标出具体位置。新增应用可以显式选择同一基础 schema 与经过审核的历史输入；不得从 starter 私有代码导入，也不得重新生成伪初始历史。

D1 会话构造与复用由 [Cloudflare 数据库适配](../../../packages/saas-cloudflare/src/database/access.ts) 拥有，应用提供 database binding 与 relations。只读页面/bootstrap 的 [请求读取作用域](../../../packages/saas-cloudflare/src/runtime/request-read-scope.ts) 复用相应主库/副本 session；它不把数据库客户端当作结果缓存，也不跨请求保留身份或租户。

本地状态位置由 [应用上下文](../../../packages/tooling/src/application/context.mjs) 的 `localStateRoot` 唯一定义，宿主开发、迁移/种子命令和本地 Drizzle 读取共享该输入；不再读取宿主旧 `.wrangler` 目录。

生成或合并迁移前读 [迁移指南](../../../docs/data/migrations.md)。目录迁移不授权改变 schema 行为、修改 SQL/snapshot/journal、应用数据库迁移或部署。生成与验证按根 [AGENTS](../../../AGENTS.md#check-scope-and-ownership) 选择。
