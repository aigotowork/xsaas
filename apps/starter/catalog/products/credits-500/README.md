# 一次性积分商品

固定一次性付款价格与购买积分包引用；当前未进入 manifest 的 sales 选择。

引用 [credits-500-entitlements](../../packages/credits-500-entitlements/README.md)，由 Billing registry 解析并供商品展示、报价和购买流程消费；支付可用性还取决于 [Stripe 绑定](../../../catalog-bindings/README.md)。

| 路径 | 职责 |
| --- | --- |
| [1.json](1.json) | one_time 价格、数量边界与固定包版本 |

销售选择见 [manifest.json](../../manifest.json)；商品结构和不可变修订方式见 [catalog 指南](../../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
