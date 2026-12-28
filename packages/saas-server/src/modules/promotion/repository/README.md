# Promotion Repo

为 [Promotion 领域](../README.md) 提供唯一存储契约、SQL 查询及原子提交。[应用装配](../../../composition/promotion/README.md) 注入会话；provider、规则选择和恢复编排由领域拥有。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 运行时工厂、Repo 契约和 SQL 组合能力的公开入口；传递保留 server-only 边界 |
| [observation/](observation/README.md) | 纯观察子入口，仅公开现有恢复读取计划 |
| [accounts/](accounts/README.md) | 附加到 Auth 原 batch 的注册/验证事实 |
| [campaigns/](campaigns/README.md) | 草稿、状态和不可变发布 |
| [claims/](claims/README.md)、[codes/](codes/README.md) | 原子参与/奖励及整批签发 |
| [onboarding/](onboarding/README.md)、[referrals/](referrals/README.md) | 固定入组、归因和推荐历史 |
| [rewards/](rewards/README.md) | 奖励状态、尝试栅栏与 due 读取 |
| [referral-payments/](referral-payments/README.md) | 收据/provider pin/来源关闭联合提交和恢复事实 |
| [discounts/](discounts/README.md) | 结账准入和 provider 资源事实 |
| [customer/](customer/README.md) | 个人账户、工作区与 membership 权威投影 |
| [queries/](queries/README.md) | Claims/Checkout 共用的使用量 SQL |

来源关闭消费 Billing 的唯一模型与原子描述符，保持在原 receipt CAS 的同一 batch。设计见 [Repo 契约](../../../../../../docs/data/repository-contracts.md)及 [Promotion 组合](../../../../../../docs/promotion/service-composition.md)。

Node 观察工具从 `@xsaas/saas-server/modules/promotion/repository/observation/index.ts` 使用 `createReferralRecoveryReadPlan`。该计划包含候选选择，仅描述带参数的 SELECT，查询实现仍唯一保留在 [recovery-read-plan.ts](referral-payments/recovery-read-plan.ts)；调用者拥有授权后的查询传输和执行生命周期。该子入口不构造 D1 会话、不执行恢复或 provider 操作。[运行时查询入口](referral-payments/recovery-queries.ts)及仓储根入口仍保留原 server-only 拒绝边界。
