# Analytics 领域值

[contracts.ts](contracts.ts) 唯一声明持久化同意上下文、outbox 记录和交付状态。Service 与 [AnalyticsRepo](../repository/README.md) 共同消费这些纯类型；领域值不从数据库表推导，也不携带 D1 或 ORM 类型。

公开入口为 [index.ts](index.ts)。同意与事件校验沿用上级 [contracts.ts](../contracts.ts) 的已有定义；重试和发送决策由 [policy](../policy/README.md) 拥有。
