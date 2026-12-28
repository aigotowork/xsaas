# 营销奖励承诺与交付

为有限奖励计划保留原始 occurrence 和预算，并通过 Billing 履约交付、hold、取消及累计撤回。

[Promotion Billing 装配](../../../composition/promotion/billing.ts) 注入存储、Billing 效果、资产观察和时钟；Claims 规划奖励，客户与维护能力读取或恢复交付。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 奖励服务与领域契约出口 |
| [contracts.ts](contracts.ts) | 奖励投影、Billing 效果和撤回协议 |
| [ports.ts](ports.ts) | 持久奖励、资产观察、接收者资格及依赖 |
| [planning.ts](planning.ts) | 有限 occurrence、原始日历锚点和预算规划 |
| [projection.ts](projection.ts) | 从实际履约与原始来源资产区分交付和可用状态 |
| [attempts.ts](attempts.ts) | 不可自动继续交付的永久 hold 原因 |
| [service.ts](service.ts) | 资格检查、尝试所有权、交付和撤回编排 |
| [planning.test.ts](planning.test.ts) | 每日/月度/年度计划与有限预算 |
| [projection.test.ts](projection.test.ts) | 完整交付、资产到期和来源撤回投影 |
| [reference.test.ts](reference.test.ts) | 已发布参考奖励配方与固定窗口 |
| [service.test.ts](service.test.ts) | 合法/拒绝状态、租约、接收者和交付结果 |
| [service-attempts.test.ts](service-attempts.test.ts) | 原生 Billing SQL 下迟到尝试的完成所有权 |

实际资产及来源关闭归 [Billing Fulfillment](../../billing/fulfillment/README.md)，活动承诺模型见 [Promotion](../README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/rewards/README.md)；应用选择会话后注入，领域不读取 DB/binding。
