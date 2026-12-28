# 仅检查功能的参考计量器

参考操作的功能准入配方，扣减列表为空。 依赖[功能定义](../../entitlements/reference.operation-access/README.md)。

属于 [manifest](../../manifest.json) 的参考发布，由 Billing registry 提供给计量消费方与参考验证；当前商品未挂载这些 meter。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | 不扣配额或积分的 meter 定义 |

准入、预留和结算行为看 [Billing](../../../../../packages/saas-server/src/modules/billing/README.md)，定义结构与发布看 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
