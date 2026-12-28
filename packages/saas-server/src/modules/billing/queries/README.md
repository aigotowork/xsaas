# Staff billing queries

Reads persisted billing facts for the live-admin [console capability](../../administration/billing/console/README.md). Callers supply the Billing runtime and authorize first; collection reads do not select providers or run settlement/recovery. Exact-target current-asset detail retains its documented recovery behavior.

| Immediate entry | Responsibility |
| --- | --- |
| [index.ts](index.ts), [contracts.ts](contracts.ts), [common.ts](common.ts) | Named readers, scope, bounded pages/time windows and cursors |
| [commerce-contracts.ts](commerce-contracts.ts), [commerce.ts](commerce.ts) | Purchase and verified payment-fact collections |
| [fulfillments.ts](fulfillments.ts) | Logical effects and separately paged attempts |
| [subscriptions.ts](subscriptions.ts), [lookup.ts](lookup.ts) | Source-labelled subscriptions and local/provider identity lookup |
| [assets/](assets/README.md) | Workspace directory, source grants and exact-target assets |
| [operations/](operations/README.md), [allocations/](allocations/README.md) | Consumption operations and their independent child allocations |
| [exceptions/](exceptions/README.md), [reviews/](reviews/README.md) | Exception and review collections |
| [audit.ts](audit.ts) | Durable operation, fulfillment and grant event pages |

Root pages precede child aggregates; purchases, payments, effects, attempts and allocations retain separate identities. Customer projections belong to [history](../history/README.md).

Read [staff query semantics](../../../../../../docs/billing/staff-queries.md) before changing grain, time/filter windows, payment-to-effect relationships or provider coverage. [Administration guidance](../../../../../../docs/billing/administration.md) owns operator use.

[Billing Repo](../repository/README.md) owns stored-fact query SQL and row projections. This module owns request validation, cursor policy, catalog/current-asset interpretation, payment-effect selection and exception rules; it does not acquire a database.
