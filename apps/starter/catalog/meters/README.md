# 参考计量配方

描述操作准入所需功能及每单位使用的扣减项，由 Billing registry 解析后供计量流程消费。引用 [entitlements](../entitlements/README.md) 与 [wallets](../wallets/README.md)，不包含执行业务操作的端点。

| 路径 | 职责 |
| --- | --- |
| [reference.free-meter/](reference.free-meter/README.md) | 参考操作的功能准入配方，扣减列表为空 |
| [reference.operation-meter/](reference.operation-meter/README.md) | 参考操作的功能准入与周期配额、积分扣减配方 |
| [reference.quota-only-meter/](reference.quota-only-meter/README.md) | 参考操作的功能准入与周期配额扣减配方 |

这些定义属于独立参考发布，当前 [products](../products/README.md) 的 meter 列表为空。配方结构见 [原生契约](../../../../packages/saas-server/src/modules/billing/catalog/contracts.ts)，参考接入边界见 [catalog 指南](../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
