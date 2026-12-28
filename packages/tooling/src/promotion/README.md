# 营销验收编排

这里承载营销与计费协作的外部验收入口。业务规则仍归 `src/lib/promotion` 与 Billing，浏览器客户旅程由 `tests/e2e` 消费。

| 路径 | 职责 |
| --- | --- |
| [stripe-sandbox/](stripe-sandbox/README.md) | 显式选择真实 Stripe 测试账户的 Checkout、推荐支付、续费及恢复验收 |

选择验收场景与证据边界先读[营销验证指南](../../../../docs/promotion/verification/README.md)，再进入相应 runner；目录存在不表示场景已执行。
