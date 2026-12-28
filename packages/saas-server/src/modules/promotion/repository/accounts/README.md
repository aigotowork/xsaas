# 认证同批营销事实

注册归因、首次验证快照与重试；prepared statements 附加到 Auth 原会话的同一个 batch。

由 [Promotion 装配](../../../../composition/promotion/README.md) 注入请求/任务会话，领域通过唯一 Repo interface 消费。

| 路径 | 职责 |
| --- | --- |
| [native-contracts.ts](native-contracts.ts) | 存储意图、输入/结果及并发边界的唯一接口 |
| [client.ts](client.ts) | 查询、行映射、条件写和原子批次 |

公开工厂和类型从 [Repo 根入口](../index.ts) 导入；业务规则见 [领域模块](../../referrals/README.md)。
