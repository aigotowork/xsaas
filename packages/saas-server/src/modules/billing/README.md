# Billing capabilities

Owns immutable catalog terms, purchases, payment coverage, fulfillment, local assets, usage and effective entitlements. Offer, payment, delivery and spendable balance remain separate facts; a browser return is not payment evidence.

[contracts.ts](contracts.ts) declares customer, usage, source, workspace-limit, maintenance and team-read capabilities. [ports.ts](ports.ts) owns dependencies; [service.ts](service.ts) constructs them; [index.ts](index.ts) exports named contracts and factories. [Application composition](../../composition/billing/index.ts) selects request/task resources and live authority.

| Immediate group | Responsibility |
| --- | --- |
| [model/](model/README.md) | Pure Billing values shared with persistence and consuming domains |
| [catalog/](catalog/README.md), [catalog-content/](catalog-content/README.md) | Versioned definitions and localized catalog descriptions |
| [commerce/](commerce/README.md) | Checkout, persisted payment facts and recovery |
| [fulfillment/](fulfillment/README.md) | Logical effects, attempts and source delivery |
| [ledger/](ledger/README.md) | Durable grants, balances and usage receipts |
| [entitlements/](entitlements/README.md) | Effective abilities, capacity and team-plan policy |
| [history/](history/README.md) | Safe customer history projections |
| [queries/](queries/README.md) | Bounded staff fact collections |
| [access/](access/README.md), [adapters/](adapters/README.md) | Authority/usage policy and production adapters |
| [subscriptions/](subscriptions/README.md) | D1/Stripe subscription reconciliation and lifecycle |
| [team-billing.ts](team-billing.ts) | Authorized team subscription summary |
| [confirm-outcome.ts](confirm-outcome.ts), [payment-return.ts](payment-return.ts), [plan-card-action.ts](plan-card-action.ts) | Pure payment feedback and plan-action decisions; adjacent tests |
| [tests/](tests/README.md) | Native capabilities and durable execution regressions |

Read [composition, authority and retries](../../../../../docs/billing/service-composition.md) before integrating usage or trusted source effects; [catalog workflow](../../../../../docs/billing/catalog.md) before publishing definitions; [staff query semantics](../../../../../docs/billing/staff-queries.md) before changing collections. [Billing guidance](../../../../../docs/billing/README.md) owns operator scenarios; staff mutations live in the separate [admin capability](../administration/billing/README.md).

[Billing Repo](repository/README.md) 唯一拥有持久化契约、SQL、行映射与原子提交；领域通过 type-only 契约依赖消费注入能力。Ledger、Commerce、Fulfillment 保留各自规则、外部顺序、幂等与恢复决策。
