# 供应商事件入口

接收 Stripe 原始 HTTP 事件，验证签名后调用注入的应用事件分发器。

[网关](../gateway.ts)挂载此入口；[Stripe 应用装配](../../../composition/billing/stripe.ts)衔接订阅与商业能力，原生认证 Webhook 适配参与签名验证。

| 路径 | 职责 |
| --- | --- |
| [stripe.ts](<stripe.ts>) | 配置判定、原始请求签名验证、事件追踪及重试响应 |
| [stripe.test.ts](<stripe.test.ts>) | 未配置、无效签名和分发失败的 HTTP 边界验证 |

订阅事件规则见[Billing](../../../modules/billing/README.md)，接入方式见[Stripe 指南](../../../../../../docs/getting-started/services/stripe.md)。
