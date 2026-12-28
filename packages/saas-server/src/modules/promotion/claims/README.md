# 活动参与准入

按固定活动条款决定参与资格，在一个原子写入中保留 claim、有限奖励 occurrence 和 enrollment 关联。

[Promotion 装配](../../../composition/promotion/index.ts) 注入 store、准入开关、时钟与 ID；签到、兑换码、新人礼和推荐支付事实都通过此核心准入。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 原生准入服务与领域契约出口 |
| [model.ts](model.ts) | 纯准入上下文、固定计划与 enrollment 投影 |
| [ports.ts](ports.ts) | 准入上下文、计划、存储及必需依赖 |
| [policy.ts](policy.ts) | 资格、限额、预算与稳定准入身份的纯选择 |
| [parameters.ts](parameters.ts) | 各命令形状的原始参数规范化 |
| [service.ts](service.ts) | 收据优先重放、条款读取和有界原子准入协调 |
| [policy.test.ts](policy.test.ts) | 资格、时间边界、开关和限额策略 |
| [injection.test.ts](injection.test.ts) | 重放先于当前配置/时间读取与独立 graph |
| [service.test.ts](service.test.ts) | 生产 SQL 的原子性、竞争与预算保留 |
| [payment-authorization.test.ts](payment-authorization.test.ts) | 固定付款奖励、当前授权与旧 worker 的原子拒绝 |
| [service.fixture.ts](service.fixture.ts) | 隔离 SQLite、真实 schema 与 batch 前竞争注入；两组断言共用 |
| `.inbox/` | 首次验证准入条件的局部反馈记录，不参与业务运行 |

有限奖励计划见 [Rewards](../rewards/README.md)，跨 claim/折扣计数见 [queries](../queries/README.md)，共享接口见 [Promotion](../README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/claims/README.md)；应用选择会话后注入，领域不读取 DB/binding。
