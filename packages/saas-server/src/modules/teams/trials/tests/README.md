# 团队试用恢复测试

验证试用服务在失败、并发和延迟恢复时保留原始尝试。

测试注入 TrialReservationRepo、TrialBilling 和时钟，不访问真实 Stripe；原始 cron 时间和持久化输入是恢复依据。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 未知供应商结果、预留拒绝、完成及原始参数重放 |

状态推进看 [service.ts](../service.ts)，供应商错误分类测试在 [adapters](../adapters/README.md)。
