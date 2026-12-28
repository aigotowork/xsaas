# 商业规则目录

保存按 `id/revision` 发布的商品、权益、钱包、权益包与计量定义。Billing、Promotion 和公共定价页的应用装配通过 [catalog registry](../../../packages/saas-server/src/modules/billing/catalog/README.md) 消费；[bundled.ts](../../../packages/saas-server/src/modules/billing/catalog/bundled.ts) 在构建期读取 JSON 并校验引用。

| 路径 | 职责 |
| --- | --- |
| [manifest.json](manifest.json) | 按 release 列出不可变定义，并为新销售选择固定商品版本 |
| [entitlements/](entitlements/README.md) | 功能、容量和周期配额的单位、作用域与组合语义 |
| [wallets/](wallets/README.md) | 积分钱包的单位与消费顺序 |
| [packages/](packages/README.md) | 将权益和积分效果组合为可引用的包 |
| [products/](products/README.md) | 商品价格、周期、数量边界及固定包引用 |
| [meters/](meters/README.md) | 操作的功能准入与配额、积分扣减配方 |

发布规则与修订流程看 [catalog 指南](../../../packages/saas-server/src/modules/billing/catalog/README.md)。多语言用途说明由 [catalog-content](../catalog-content/README.md) 拥有，Stripe 环境映射由 [catalog-bindings](../catalog-bindings/README.md) 拥有；这里的定义本身不会创建供应商资源或自动发放权益。
