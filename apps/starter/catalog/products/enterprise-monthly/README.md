# Enterprise 月付商品

为 Enterprise 月付销售选择提供订阅商品定义。

引用 [enterprise-entitlements](../../packages/enterprise-entitlements/README.md)，由 Billing registry 解析并供商品展示、报价和购买流程消费；支付可用性还取决于 [Stripe 绑定](../../../catalog-bindings/README.md)。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | 月周期价格、试用设置与固定包版本 |

销售选择见 [manifest.json](../../manifest.json)；商品结构和不可变修订方式见 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
