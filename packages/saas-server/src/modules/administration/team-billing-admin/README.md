# Staff subscription billing

`createTeamBillingAdministration` implements the public risk and cancellation contract with an injected TeamBillingRepo, provider, reconciliation and missing-subscription settlement. Authorized browser actions, the internal API and the ban workflow receive this capability. The service does not resolve a database, Stripe client or session.

`TeamBillingRisk` is a resolved display summary. Its `planId` comes from the returned `plan.id`, whose shared value shape is owned by [subscriptions/model.ts](../../billing/subscriptions/model.ts). The installed service keeps the application's `getPlan` mapping, including its default display plan for absent or unknown stored IDs. The pure read contract is also reachable through account impact types in applications without Billing; it does not require their own sellable-plan catalog or install this service. Raw stored IDs remain unchanged, and purchase commands retain their application catalog enum validation.

[Application composition](../../../composition/teams/billing.ts) selects the concrete implementations. The existing subscription lifecycle remains authoritative: cancellation is immediate, invoices outstanding usage and never credits unused time. A missing provider subscription is settled idempotently; other failures remain retryable. A queued retry carries its original subscription ID.

The impact read counts all listed open invoices for the customer. Its existing outage fallback returns an empty warning without failing the rest of the risk summary. The [account suspension model](../../../../../../docs/identity/suspension-and-blocklist.md) owns the staff policy and ban ordering.
