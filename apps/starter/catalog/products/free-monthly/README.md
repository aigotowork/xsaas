# Free 商品

为免费销售选择提供零价月周期商品与基础权益包引用。

引用 [free-entitlements](../../packages/free-entitlements/README.md)，由 Billing registry 解析并供商品展示、报价和购买流程消费；支付可用性还取决于 [Stripe 绑定](../../../catalog-bindings/README.md)。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | 免费商品价格、数量边界与固定包版本 |

销售选择见 [manifest.json](../../manifest.json)；商品结构和不可变修订方式见 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
