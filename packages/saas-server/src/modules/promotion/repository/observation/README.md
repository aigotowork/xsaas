# Promotion 纯查询观察入口

为 Node 验收工具提供既有推荐支付恢复读取计划。调用者持有授权查询 transport；本入口只描述参数化 SELECT。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 仅重导出 [recovery-read-plan.ts](../referral-payments/recovery-read-plan.ts) 的 `createReferralRecoveryReadPlan`，候选查询由该计划内部复用，保持实现唯一 |

证据收集由 [Sandbox 观察工具](../../../../../../tooling/src/promotion/stripe-sandbox/referral-payments/README.md)负责；运行时工厂、D1 会话与 server-only 边界见[仓储入口](../README.md)。
