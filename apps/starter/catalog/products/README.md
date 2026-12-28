# 商品定义

为报价、购买与定价展示保存固定版本的价格、周期、数量边界及包引用。Billing registry 读取这些定义；[manifest](../manifest.json) 选择新销售版本，[Stripe 绑定](../../catalog-bindings/README.md) 决定供应商环境是否可购买。

| 路径 | 职责 |
| --- | --- |
| [credits-500/](credits-500/README.md) | 固定一次性付款价格与购买积分包引用；当前未进入 manifest 的 sales 选择 |
| [enterprise-monthly/](enterprise-monthly/README.md) | 为 Enterprise 月付销售选择提供订阅商品定义 |
| [enterprise-yearly/](enterprise-yearly/README.md) | 为 Enterprise 年付销售选择提供订阅商品定义 |
| [extra-seats-monthly/](extra-seats-monthly/README.md) | 为月付席位附加项提供可按数量购买的订阅商品定义 |
| [extra-seats-yearly/](extra-seats-yearly/README.md) | 为年付席位附加项提供可按数量购买的订阅商品定义 |
| [free-monthly/](free-monthly/README.md) | 为免费销售选择提供零价月周期商品与基础权益包引用 |
| [pro-monthly/](pro-monthly/README.md) | 为 Pro 月付销售选择提供订阅商品定义 |
| [pro-yearly/](pro-yearly/README.md) | 为 Pro 年付销售选择提供订阅商品定义 |

权益内容进入 [packages](../packages/README.md)，多语言用途说明进入 [catalog-content](../../catalog-content/README.md)；修订与发布约束见 [catalog 指南](../../../../packages/saas-server/src/modules/billing/catalog/README.md)。
