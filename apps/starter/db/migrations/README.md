# D1 迁移历史

保存 Drizzle 生成的 SQL 与对应 schema 快照，供本地和部署迁移消费。

根 drizzle.config.ts 指向本目录和父级 schema；维护入口按[迁移指南](../../../../docs/data/migrations.md)生成和审阅。

带编号或时间戳的子目录由 Drizzle 整体生成，包含 migration.sql 和 snapshot.json；维护导航集中在本入口。

| 路径 | 职责 |
| --- | --- |
| [20261102215317_initial_better_auth/migration.sql](<20261102215317_initial_better_auth/migration.sql>) | Better Auth 与当前业务表的初始迁移；同目录 snapshot.json 是生成快照 |
| [20261103073340_restore_cms_search/migration.sql](<20261103073340_restore_cms_search/migration.sql>) | CMS 搜索索引迁移；同目录 snapshot.json 是生成快照 |

表定义见[schema.ts](../schema.ts)；配置入口见[drizzle.config.ts](../drizzle.config.ts)。
