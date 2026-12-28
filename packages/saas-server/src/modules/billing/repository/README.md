# Billing Repo

Owns Billing D1 reads, record mapping, conditional writes and atomic commits. Application supplies one selected primary session with createDatabaseClient; Services consume the interfaces in [contracts.ts](contracts.ts), never database bindings or query builders. [Billing model](../model/README.md) owns shared pure values.

| Path | Responsibility |
| --- | --- |
| [index.ts](index.ts), [client.ts](client.ts) | Named factories and same-session capability composition |
| [contracts.ts](contracts.ts) | Explicit semantic read and atomic commit contracts |
| [ledger.ts](ledger.ts), [ledger-intents.ts](ledger-intents.ts) | Compile financial intents and commit receipt, optimistic guards, balances, grants, allocations, ledger and events in one D1 batch |
| [ledger-mapping.ts](ledger-mapping.ts), [purchase.ts](purchase.ts) | Database records to canonical pure values |
| [source-funding.ts](source-funding.ts), [eligibility.ts](eligibility.ts) | Same-batch funding authority and current recipient predicates |
| [source-closure.ts](source-closure.ts) | Promotion-owned joint batch descriptors for accepted source selection and permanent closure; never commits separately |
| [checkout.ts](checkout.ts), [checkout-links.ts](checkout-links.ts) | Original purchase/admission CAS graph and command/audit recovery batch |
| [payments.ts](payments.ts), [fulfillment.ts](fulfillment.ts) | Immutable payment intake, projection, due reads, logical effects and attempt/event writes |
| [payment-facts.ts](payment-facts.ts), [provider-facts.ts](provider-facts.ts) | Bounded monetary evidence, source ownership and durable scan checkpoint CAS |
| [entitlements.ts](entitlements.ts), [order-snapshots.ts](order-snapshots.ts) | Stored entitlement sources and one bounded purchase-history snapshot read |
| [subscriptions.ts](subscriptions.ts), [team-subscriptions.ts](team-subscriptions.ts) | Subscription/customer claims, trial facts, conditional mirrors and authorized staff risk facts |
| [staff-queries.ts](staff-queries.ts), query-* | Bounded stored-fact reads with scope-bound keyset pagination and read projections |
| [reviews.ts](reviews.ts) | Append-only staff decision receipts and source facts |
| [source-assets.ts](source-assets.ts), [analytics-sources.ts](analytics-sources.ts) | Bounded trusted Promotion and Analytics source projections |

Ledger services retain validation, allocation, exact replay, optimistic replanning and reversal decisions. Commerce retains provider sequencing, evidence proof and uncertain-response recovery; Fulfillment retains effect selection and retry policy. Staff services retain input validation, catalog interpretation, exception selection and safe customer projections. Repo never invokes those services or chooses a provider.

A zero-row conditional statement does not fail D1 batch automatically. Ledger guards every required descriptor with its NOT NULL receipt guard; checkout guards both required link writes. Conditional event emission observes the preceding mutation. No independently committed Repo calls replace a required joint graph.
