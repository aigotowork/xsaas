# 资产与用量账本

保存 grant、余额 bucket、用量预留与实际扣费，并以原子批次维护收据、事件和资金变动。

Access 用量、Fulfillment 与受控管理能力消费账本；[Billing 装配](../../../composition/billing/index.ts) 注入 BillingLedgerRepo。Promotion 通过 Billing 纯 model 和 Repo 的原子联合描述符协作。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 账本工厂及领域值契约出口 |
| [contracts.ts](contracts.ts) | 命令、余额、操作、事件及来源协议 |
| [service.ts](service.ts) | 组合 grant、用量和历史能力 |
| [execution.ts](execution.ts) | 精确命令重放、拒绝记录及乐观重试编排；Repo 一次提交完整计划 |
| [values.ts](values.ts) | 目标 key、规范化参数和整数值校验 |
| [allocation.ts](allocation.ts) | 按纯 bucket 快照选择分配并投影领域值 |
| [balances.ts](balances.ts) | 通过 Repo 加载余额并规划锁定及 bucket/ledger 语义意图 |
| [grants.ts](grants.ts) | 来源 grant 与资产写入 |
| [usage.ts](usage.ts) | reserve/extend/start/commit/release 等用量状态推进 |
| [history.ts](history.ts) | 账本、事件和操作的有界读取 |
| [reversal.ts](reversal.ts) | 原始来源累计撤回选择和执行 |
| [allocation.test.ts](allocation.test.ts) | 分配选择器测试 |
| [billing-state-allocation.test.ts](billing-state-allocation.test.ts) | 分配状态边界 |
| [reversal.test.ts](reversal.test.ts) | 累计来源撤回测试 |

业务执行如何持有和结算预留见 [Billing](../README.md)，权益投影见 [Entitlements](../entitlements/README.md)。

SQL、行映射及零行回滚守卫见 [Billing Repo](../repository/README.md)。领域不持有 D1/Drizzle 或 SQL。
