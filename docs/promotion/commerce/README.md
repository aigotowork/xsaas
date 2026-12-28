---
schema: document
description: Promotion Commerce 的职责、入口与详细设计导航
links: [./model.md, ./checkout.md, ./facts.md, ./orders.md, ./resources.md]
---

# Promotion Commerce

Commerce 拥有 Stripe 优惠资源、折扣准入、规范付款与退款事实、订单投影及邀请返利决策。它向 Core 提供固定的准入事实，并把已受理奖励交给 Rewards/Billing；Analytics 只观察事件，不判定资格。

| 需要了解 | 文档 |
| --- | --- |
| 资源、折扣、支付证据、返利与恢复模型 | [Commerce 设计](model.md) |
| Checkout 优惠选择与共享准入 | [Checkout](checkout.md) |
| 付款金额、退款与完整性 | [付款事实](facts.md) |
| 客户订单投影 | [订单](orders.md) |
| Coupon/PromotionCode 管理操作 | [优惠资源](resources.md) |

精确边界见相关 [Commerce contracts](../../../packages/saas-server/src/modules/promotion/discounts) 与 [billing commerce contracts](../../../packages/saas-server/src/modules/billing/commerce)。跨域规则见[Promotion 架构](../architecture.md)；验证范围见[付款验证](../verification/payments.md)。
