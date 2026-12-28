# 数据库工具输入

为受权限保护的数据库检查、场景查询和工作台定义有界请求。这里只校验工具输入，不修改数据库 schema、迁移或执行 SQL。

| 文件 | 职责 |
| --- | --- |
| [database-explorer.schema.ts](database-explorer.schema.ts) | 检查器查询与动作输入 |
| [database-scenario.schema.ts](database-scenario.schema.ts) | 自动收集场景输入、验证与规范序列化 |
| [query-input.ts](query-input.ts) | 共享时间、数量、可选值规则与输入定义契约 |
| [query-inputs/](query-inputs/README.md) | 按拥有领域声明的唯一参数 schema |
| [database-studio.schema.ts](database-studio.schema.ts) | Studio 请求输入 |
| [database-explorer.schema.test.ts](database-explorer.schema.test.ts) | 检查器字段和场景参数边界 |
| [query-input.test.ts](query-input.test.ts) | 通知分页边界、成对游标与传输快照 |

实际权限与执行由后台数据库工具服务负责；持久化设计见 [数据](../../../../../../docs/data/README.md)。返回 [共享校验](../../../contracts/schemas/README.md)。
