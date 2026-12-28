# 推荐支付返利与恢复

将冻结 enrollment 和可信现金历史转成持久返利决定，协调原始奖励签发、review 关闭与累计撤回。

[Promotion 维护装配](../../../composition/promotion/maintenance.ts) 注入 Billing 历史、原始 enrollment、Claims、Rewards、存储和时钟；不从浏览器返回或单条未覆盖历史推断收入。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 有界恢复能力与领域契约出口 |
| [contracts.ts](contracts.ts) | 支付证据、规则、决定、收据和恢复协议 |
| [ports.ts](ports.ts) | 收据持久化、恢复选择与所需协作者 |
| [persistence-policy.ts](persistence-policy.ts) | 原始奖励闭合选择、恢复时间和现有上限 |
| [policy.ts](policy.ts) | 完整覆盖、实收金额、序位和返利/撤回纯选择 |
| [service.ts](service.ts) | 先保存决定，再协调原始奖励与累计撤回 |
| [recovery.ts](recovery.ts) | 有界买家/支付对账和结果推进 |
| [recovery-read.ts](recovery-read.ts) | 恢复预算、scope 投影及恢复派发选择 |
| [policy.test.ts](policy.test.ts) | 实收、零现金、完整历史和金额边界 |
| [service.test.ts](service.test.ts) | 原始预算、奖励恢复和累计撤回重放 |
| [store.test.ts](store.test.ts) | 竞争供应商范围及旧版本收据拒绝 |
| [acceptance.test.ts](acceptance.test.ts) | 返利决定与永久原始来源关闭的联合 SQL 验证 |
| [recovery.test.ts](recovery.test.ts) | 恢复结果和已确认收据推进 |
| [recovery-read.test.ts](recovery-read.test.ts) | 精确范围、全局公平与首次恢复条件 |
| [recovery-history.test.ts](recovery-history.test.ts) | 原始支付证据与历史覆盖不能被奖励数量替代 |

证据来源见 [Billing facts](../../billing/commerce/facts/README.md)，资产交付见 [Rewards](../rewards/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/referral-payments/README.md)；应用选择会话后注入，领域不读取 DB/binding。
