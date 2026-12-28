# 权益包定义

将固定版本的权益和钱包效果组合，供 [products](../products/README.md) 或显式 Grant 来源引用。Billing 解析包并交给履约流程，Promotion 只选择包与授予计划。

| 路径 | 职责 |
| --- | --- |
| [credits-500-entitlements/](credits-500-entitlements/README.md) | 为一次性积分商品提供付款覆盖下的积分授予效果 |
| [enterprise-entitlements/](enterprise-entitlements/README.md) | 为 Enterprise 月付和年付商品提供基础席位与项目容量 |
| [extra-seats-entitlements/](extra-seats-entitlements/README.md) | 为额外席位订阅提供可叠加的席位容量 |
| [free-entitlements/](free-entitlements/README.md) | 为 Free 商品提供基础席位与项目容量 |
| [pro-entitlements/](pro-entitlements/README.md) | 为 Pro 月付和年付商品提供基础席位与项目容量 |
| [promotion-reference-credit-7d/](promotion-reference-credit-7d/README.md) | 提供显式发放、按七日寿命到期的积分效果，供营销奖励固定包版本 |
| [promotion-reference-credit-unit/](promotion-reference-credit-unit/README.md) | 提供显式发放、按两日寿命到期的积分效果，供营销奖励按数量展开 |
| [promotion-reference-trial/](promotion-reference-trial/README.md) | 提供 grant window 内的参考操作功能，用于显式奖励试用 |
| [promotion-reference-trial-quota/](promotion-reference-trial-quota/README.md) | 组合试用窗口内的参考操作功能与月配额，复用原自然月周期 |
| [reference-operations-entitlements/](reference-operations-entitlements/README.md) | 为参考计量场景组合功能、月配额和显式发放的到期积分 |

效果类型见 [原生契约](../../../../packages/saas-server/src/modules/billing/catalog/contracts.ts)，发布语义见 [catalog 指南](../../../../packages/saas-server/src/modules/billing/catalog/README.md)，营销奖励限制见 [rewards](../../../../docs/promotion/rewards.md)。
