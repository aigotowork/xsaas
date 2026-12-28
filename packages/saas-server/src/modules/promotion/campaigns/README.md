# 活动草稿与发布

维护活动草稿、不可变发布版本和启停状态，并在发布前验证奖励套餐及结账资源。

[Promotion 装配](../../../composition/promotion/index.ts) 提供 D1、套餐/Checkout 校验器和时钟；管理能力消费本服务，Claims 等能力读取已发布版本。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 服务工厂与领域契约出口 |
| [ports.ts](ports.ts) | 草稿/发布存储与外部条款校验依赖 |
| [service.ts](service.ts) | 输入校验、预览、草稿变更、发布与状态编排 |
| [policy.ts](policy.ts) | 奖励计划、编辑/状态限制和规则身份 |
| [catalog.ts](catalog.ts) | 复用 Billing 固定套餐选择验证奖励配方 |
| [checkout.ts](checkout.ts) | 通过注入上下文验证发布的折扣资源 |
| [catalog.test.ts](catalog.test.ts) | 奖励配方与支付依赖边界 |
| [checkout.test.ts](checkout.test.ts) | 真实绑定 Coupon/Code 的发布条件 |
| [lifecycle.test.ts](lifecycle.test.ts) | 草稿竞争、发布不可变性与状态矩阵 |
| [policy.test.ts](policy.test.ts) | 纯编辑、身份与状态策略 |

共同业务类型见 [contracts.ts](../contracts.ts)；跨领域边界见 [Promotion](../README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/campaigns/README.md)；应用选择会话后注入，领域不读取 DB/binding。
