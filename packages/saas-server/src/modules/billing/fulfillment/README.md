# 计费权益履约

将固定套餐和已确认支付覆盖规划为稳定效果，执行 grant，并处理可信 Promotion 来源的持久关闭和累计撤回。

[Billing 服务](../service.ts)、Commerce 支付处理及 [Promotion Billing 装配](../../../composition/promotion/billing.ts) 使用此能力；资产及消耗写入交给 Ledger。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 可信来源与手工履约能力的命名出口 |
| [contracts.ts](contracts.ts) | 效果、执行、来源 grant 和撤销协议 |
| [selector.ts](selector.ts) | 套餐、支付和来源到固定效果的纯规划 |
| [calendar.ts](calendar.ts) | UTC 锚点、额度窗口与支付覆盖周期 |
| [eligibility.ts](eligibility.ts) | Promotion 接收者事实的共享业务判定 |
| [service.ts](service.ts) | 原始效果持久化、交付尝试、重试及来源 hold/revoke |
| [reversal-contracts.ts](reversal-contracts.ts) | 累计原始来源撤回协议 |
| [reversal.ts](reversal.ts) | 保持原始来源身份的累计撤回编排 |
| [calendar.test.ts](calendar.test.ts) | 支付月度覆盖测试 |
| [billing-state-calendar.test.ts](billing-state-calendar.test.ts) | 额度日历状态边界 |
| [eligibility.test.ts](eligibility.test.ts) | 个人接收者资格及可恢复拒绝 |
| [source-selector.test.ts](source-selector.test.ts) | 可信 Promotion 来源规划 |
| [source-state.test.ts](source-state.test.ts) | 恢复、永久 hold 和 revoke 状态测试 |

业务层保证见 [Billing](../README.md)，原子余额与撤回计算见 [Ledger](../ledger/README.md)。

效果/尝试持久化与联合来源关闭描述符由 [Billing Repo](../repository/README.md) 提供；领域保留可信来源校验、规划、重试及累计撤回。
