# 通知 Repo

实现 [NotificationRepo](contracts.ts) 的存储意图，由 [通知装配](../../../composition/communications/notifications.ts) 注入请求或任务的 D1 会话；[通知 Service](../README.md) 通过接口消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 工厂与类型的公开入口 |
| [contracts.ts](contracts.ts) | 查询、原子发布、明确拒绝和不确定失败的唯一契约 |
| [client.ts](client.ts) | Drizzle 查询、行映射、同批发布及收据清理 |
| [inbox-query.ts](inbox-query.ts) | 收件箱可见性、游标与排序的唯一原生查询 |
| [inspection.ts](inspection.ts) | 自动发现的有界收件箱投影，省略正文 |

共享值来自通知 [model](../model/README.md) 与 [policy](../policy/README.md)，成员 SQL 来自 [teams](../../teams/repository/README.md)。[真实 D1 测试](../../../../../../tests/integration/notifications.test.ts) 验证回滚、竞争、容量与可见性；架构理由见 [Repo 设计](../../../../../../docs/data/repository-contracts.md)。
