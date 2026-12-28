# 认证入口中的 Stripe Webhook

复用官方 Better Auth Stripe 插件的签名验证入口，将可信事件交给应用计费分发。

[Stripe Webhook API](../../../../runtime/http/webhooks/stripe.ts) 显式注入每次请求的 Auth 工厂与事件处理器；插件只保留原生 endpoint，不接管工作区 Customer 或订阅。

| 路径 | 职责 |
| --- | --- |
| [webhook.ts](webhook.ts) | 构造 endpoint-only 插件、保留签名请求体并向上传播计费分发失败 |
| [webhook.test.ts](webhook.test.ts) | 签名/时效拒绝、入口字节保留、失败重投及无注册 Customer 副作用 |

认证组装见 [Auth](../README.md)，订阅事实归 [Billing](../../../billing/README.md)。
