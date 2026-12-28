# 数据库说明与结构图

从 Drizzle 原生表和字段元数据构建后台数据库字典与关系图。

后台数据库页消费 getDatabaseDictionary/getDatabaseSchemaGraph；语言说明来自生成 messages，表、列、索引和外键来自 schema。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 按 locale 缓存表说明并推导字段存储格式 |
| [metadata.ts](<metadata.ts>) | 核心表说明及领域元数据组合 |
| [analytics.ts](<analytics.ts>)、[billing.ts](<billing.ts>)、[communications.ts](<communications.ts>)、[promotion.ts](<promotion.ts>) | 各领域表与字段说明映射 |
| [types.ts](<types.ts>) | 字段说明、格式和表元数据类型 |
| [graph.ts](<graph.ts>) | 原生 schema 关系与索引图投影 |
| [dictionary.test.ts](<dictionary.test.ts>)、[graph.test.ts](<graph.test.ts>) | 字段/表覆盖和图结构验证 |

结构来源见[schema.ts](../schema.ts)，后台读取协议见[database-inspector](../../../../packages/saas-server/src/modules/administration/database-inspector/README.md)。
