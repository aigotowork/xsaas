# 配额与积分参考计量器

参考操作的功能准入与周期配额、积分扣减配方。 依赖[功能与配额](../../entitlements/README.md)及 [credits 钱包](../../wallets/credits/README.md)。

属于 [manifest](../../manifest.json) 的参考发布，由 Billing registry 提供给计量消费方与参考验证；当前商品未挂载这些 meter。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | requiredFeatures 与两类 debit 的固定引用 |

准入、预留和结算行为看 [Billing](../../../../../packages/saas-server/src/modules/billing/README.md)，定义结构与发布看 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
