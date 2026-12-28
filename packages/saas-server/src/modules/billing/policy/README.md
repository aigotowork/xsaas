# Stripe 事件目录

[stripe-webhook-events.json](stripe-webhook-events.json) 是订阅与 commerce 各自接收的 Stripe 事件目录。原生 [订阅 webhook](../subscriptions/webhook.ts) 和 [Stripe setup](../../../../../../packages/tooling/src/commands/stripe-setup.mjs) 复用这份输入，事件业务处理仍由对应服务拥有。

修改事件集合时同时核对 [Billing](../README.md) 的原生处理能力与供应商配置；保留订阅恢复和支付事实接入，不把新购买开关当作停用历史回调的授权。持久化事实见 [storage](../storage/README.md)。
