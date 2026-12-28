# 活动结账折扣

将供应商折扣资源管理与客户结账准入分开，关联固定活动条款、原始请求和真实供应商对象。

[Promotion 装配](../../../composition/promotion/index.ts) 为 Billing/Teams 提供 Checkout 能力，[折扣装配](../../../composition/promotion/discounts.ts) 为管理端提供资源生命周期能力。

| 路径 | 职责 |
| --- | --- |
| [checkout/README.md](checkout/README.md) | 选择报价、保留原始准入收据并关联 native/legacy Checkout |
| [resources/README.md](resources/README.md) | 准备、导入、验证、禁用和恢复 Coupon/PromotionCode |

领域关系见 [Promotion](../README.md)，购买与支付事实由 [Billing Commerce](../../billing/commerce/README.md)拥有。
