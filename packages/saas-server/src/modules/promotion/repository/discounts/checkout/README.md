# 结账折扣持久化

原始 scoped admission、唯一供应商关联、共同容量人口及活动/actor 事实。

由 [Promotion 装配](../../../../../composition/promotion/README.md) 注入请求/任务会话，领域通过唯一 Repo interface 消费。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 存储意图、输入/结果及并发边界的唯一接口 |
| [client.ts](client.ts) | 查询、行映射、条件写和原子批次 |
| [offers-client.ts](offers-client.ts) | 活动 revision 及个人 actor 的只读事实 |

公开工厂和类型从 [Repo 根入口](../../index.ts) 导入；业务规则见 [领域模块](../../../discounts/checkout/README.md)。
