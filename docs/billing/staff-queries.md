---
schema: document
description: Staff billing query semantics
---

# Staff billing query semantics

> [Module entry](../../packages/saas-server/src/modules/billing/queries/README.md) · [Domain guidance](README.md)

[The native entry](../../packages/saas-server/src/modules/billing/queries/index.ts) exports the named readers and their value contracts. Every reader
requires the supplied Billing runtime; it never selects a database, provider, catalog or clock.
The staff adapter supplies live authority before invoking it.

These server-only collection readers observe persisted billing facts. Call them through the live-admin wrappers in [`admin/billing/console`](../../packages/saas-server/src/modules/administration/billing/console); collections do not authorize a customer target or run payment recovery, scheduled grants, settlement or provider requests. The exact customer detail `assets.getCurrentAssets` deliberately preserves the entitlement service's recovery behavior, described below. Customer projections remain in `billing/history`.

[`contracts.ts`](../../packages/saas-server/src/modules/billing/queries/contracts.ts) and [`common.ts`](../../packages/saas-server/src/modules/billing/queries/common.ts) own shared scope, page, UTC time windows and cursors. Scopes distinguish platform, a workspace with an explicit `includeResources`, and one exact target. A workspace target without a resource never includes resource branches implicitly. Root pages default to 25 and cap at 100. Broad collections default to the last 30 days and cap an explicit interval at 90 days. Exact object identities, purchase children and scoped provider identities can locate retained history without that default window. Cursors retain a default window and bind the collection and every filter; changing filters starts a fresh page. Mutable states have no cross-request snapshot guarantee.

Commerce contracts live in [`commerce-contracts.ts`](../../packages/saas-server/src/modules/billing/queries/commerce-contracts.ts), validated by [`billing-console/commerce.ts`](../../packages/saas-server/src/modules/billing/schemas/console/commerce.ts):

| Reader | Root and time semantics |
| --- | --- |
| `commerce.listAdminPurchases` / `getAdminPurchase` | One original purchase; `createdAt` filtering/order; grouped effect and payment-processing summaries preserve separate meanings. Exact buyer email differs from current beneficiary member email. |
| `commerce.listAdminPaymentFacts` | One verified, persisted provider event/object fact under an exact purchase; optional filter uses `occurredAt`, ordering uses local `createdAt`. |
| `fulfillments.listAdminFulfillments` / `getAdminFulfillment` | One logical effect; selected `createdAt`, `dueAt` or `updatedAt` determines filtering/order. Count/latest attempt are bounded projections; the attempt array is deliberately unloaded. |
| `fulfillments.listAdminFulfillmentAttempts` | One execution attempt under an exact fulfillment, independently paged by `startedAt` and ID. |
| `subscriptions.listAdminSubscriptions` | Source-labelled native purchase rows and legacy team mirrors; native payment status and legacy Stripe subscription status retain their distinct meanings. No unverified cross-source deduplication or invented historical product reference. |
| `lookup.lookupBillingObject` | Typed local IDs or provider/account/mode/kind/ID lookup. Provider lookups return original purchases with stored links; missing optional links remain unknown remote coverage. |

Payment-to-effect queries pass `paymentFactId` to the fulfillment reader. The reader uses the original paid coverage and fixed catalog selector, then finds existing exact effect keys. Multiple provider facts can refer to the same effect. Missing confirmed coverage/rules or more than 10,000 selected effects returns an explicit incomplete-relationship limitation, never a guessed time-based match. This reads existing effects; it does not create missing ones. Fulfillment `phase` and retry eligibility come from [`fulfillment-summary.ts`](../../packages/saas-server/src/modules/billing/commerce/fulfillment-summary.ts).

Provider JSON paths are declared in [`billing-provider-fields.ts`](../../packages/saas-server/src/modules/billing/storage/billing-provider-fields.ts). The [staff query Repo](../../packages/saas-server/src/modules/billing/repository/query-commerce.ts) and [schema expression indexes](../../packages/saas-server/src/modules/billing/storage/billing-schema.ts) use the same literal paths for retained invoice, payment-intent, charge, price and product links. SQLite builds those indexes over existing rows, so no data backfill or second object registry is required. A missing JSON field is not proof that Stripe has no such object; provider queries expose that coverage limit. These facts do not model full cash receipts, taxes, MRR or subscription lifecycle history.

Root pages precede child aggregates. Summaries group by parent/status instead of joining multiplicative payment/effect/attempt bags. Attempts, payment facts, effects, allocations and events retain independent pages. Balances and effective rights use their existing domain selectors; platform collections do not iterate `getSummary`, whose target-level recovery writes remain intentional.

## Assets and consumption

Native contracts live in [`assets/contracts.ts`](../../packages/saas-server/src/modules/billing/queries/assets/contracts.ts), [`operations/contracts.ts`](../../packages/saas-server/src/modules/billing/queries/operations/contracts.ts) and [`allocations/contracts.ts`](../../packages/saas-server/src/modules/billing/queries/allocations/contracts.ts). Runtime inputs reuse the shared declarations through [`billing-console/assets.ts`](../../packages/saas-server/src/modules/billing/schemas/console/assets.ts). The actual console consumer is [`console/assets.ts`](../../packages/saas-server/src/modules/administration/billing/console/assets.ts), which gates every boundary with the live staff principal.

| Reader | Meaning |
| --- | --- |
| `assets.findAssetWorkspaces` | One personal/shared workspace, searched by name, slug, exact ID, billing/owner/member email. Directory identity is not a time-window collection. Literal substring search supports long emails and literal `%`/`_` within D1's limits. |
| `assets.listAssetGrants` | One durable source grant at the explicit workspace/resource scope, with bounded `createdAt` window and native cursor. Including-resource sources are not combined current entitlements or balances. |
| `assets.getCurrentAssets` | Exact customer target only: entitlement recovery → one entitlement/source read → authoritative spendable balance summary. Virtual legacy/free-plan projections remain separate from actionable durable grants. This is never called in a platform or including-resource loop. |
| `operations.listAdminOperations` / `getAdminOperation` | One operation with SQL filters applied before paging; `createdAt` or `updatedAt` governs its window/order. Exact operation ID can locate deep history. Detail resolves the original fixed meter; upper bound, actual usage, reserved charges and settled charges retain separate meanings. |
| `allocations.listOperationAllocations` | Exact operation's timeless child collection, independently cursor-paged through its unique bucket and grant. `amount` is cumulative allocation, `consumed` is actual debit; bucket totals may include other operations. No current-availability inference is made from stored bucket remainder. |

Resource ownership adapters provide neither names nor business detail links. The console marks that presentation as unconnected and retains actual IDs. Historical operation evidence remains readable after a business resource disappears; fresh manual effects still require the existing target authorization. Operation events and ledger entries use separate exact-target cursors. The staff UI exposes no arbitrary consumption commit or release.
