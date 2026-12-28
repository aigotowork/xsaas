# 有效权益与团队套餐策略

合并当前有效 grant、旧订阅套餐和固定目录条款，产生有效权益及工作区限制。

[Billing 服务](../service.ts)、用量接入和精确资产详情消费服务；权益读取会协调到期 grant 与已付购买恢复。浏览器可消费纯 selector 和团队套餐策略。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 有效 grant、权益摘要、检查与旧套餐投影 |
| [selector.ts](selector.ts) | 有效期、目标 scope 和兼容版本权益的纯合并 |
| [service.ts](service.ts) | 权益摘要、检查、可用 meter 和团队限制读取 |
| [team-plan.ts](team-plan.ts) | 旧订阅套餐、附加项及宽限期的统一策略 |
| [selector.test.ts](selector.test.ts) | 基础最大值与增量、scope 和版本合并 |
| [team-plan.test.ts](team-plan.test.ts) | 团队套餐权益和访问生命周期 |

金额余额由 [Ledger](../ledger/README.md)拥有；固定定义见 [Catalog](../catalog/README.md)。
