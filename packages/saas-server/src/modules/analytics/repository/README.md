# Analytics Repo

The [contract](contracts.ts) covers consent context, source association and delivery outbox persistence. The [client](client.ts) composes the D1 implementations while keeping token arbitration, leases and retention predicates inside this Repo.

`syncAtomically` inserts the new context and revokes its predecessor in one D1 batch. Outbox claims use conditional writes; expired claims preserve unknown remote outcomes. The bounded sweep retains its existing order and limits, and never modifies Billing facts.

Application composition injects the current D1 session. Analytics service policy consumes `AnalyticsRepo`; Billing-owned payment facts are supplied separately through Billing's read capability.
