# Promotion

Owns campaign versions, admission decisions, participation and reward promises. Billing owns money/assets, Auth owns identity, and Workspaces owns personal tenant establishment. Each capability has its own native contract and named entry; [contracts.ts](contracts.ts) contains shared declarations.

| Immediate capability | Responsibility |
| --- | --- |
| [campaigns/](campaigns/README.md) | Drafts, immutable revisions and validation |
| [claims/](claims/README.md), [codes/](codes/README.md) | Atomic participation/occurrences and bounded code issuance |
| [check-ins/](check-ins/README.md), [onboarding/](onboarding/README.md) | Calendar/rolling and verified-account admission |
| [referrals/](referrals/README.md) | Attribution, candidates and masked history |
| [rewards/](rewards/README.md) | Durable reward delivery/cancellation and late-worker fencing |
| [discounts/](discounts/README.md) | Provider resources and receipt-bound checkout admission |
| [referral-payments/](referral-payments/README.md) | Original payment receipt reconciliation and recovery |
| [customer/](customer/README.md), [queries/](queries/README.md) | Live customer authority and persisted-fact reads |

[Application composition](../../composition/promotion/index.ts) selects sessions and injects [Promotion Repo](repository/README.md), clocks and cross-domain capabilities per invocation. Auth receives same-session fact statements; staff operations use the separate [admin capability](../administration/promotion/README.md). Constructors do not select runtime resources or request identity.

Read [capability composition and persistence guarantees](../../../../../docs/promotion/service-composition.md) for dependencies, atomic boundaries, recovery budgets and original fact identity; [domain architecture](../../../../../docs/promotion/architecture.md) and [operator playbooks](../../../../../docs/promotion/README.md) own cross-domain scenarios.
