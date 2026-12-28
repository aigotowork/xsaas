---
schema: document
description: Billing capability composition and durable execution
---

# Billing capability composition and durable execution

> [Module entry](../../packages/saas-server/src/modules/billing/README.md) · [Domain guidance](README.md)

Billing owns immutable catalog terms, purchases and payment coverage, fulfillment effects/attempts,
local assets and usage operations, effective entitlements and safe customer history. The five facts
remain separate: an offer is not a purchase; payment is not delivery; delivery is not spendable
balance; a browser return is not a paid receipt.

[Native contracts](../../packages/saas-server/src/modules/billing/contracts.ts) expose `BillingCustomer`, `BillingUsage`, `BillingSources`,
`BillingWorkspaceLimits`, `BillingMaintenance` and `BillingTeamReader`.
[Pure shared Billing values](../../packages/saas-server/src/modules/billing/model/README.md) are owned by Billing and remain independent of database rows.
[index.ts](../../packages/saas-server/src/modules/billing/index.ts) exports named factories and contracts; [service.ts](../../packages/saas-server/src/modules/billing/service.ts) implements
`createBillingService({runtime,adapters,access,enabled,returnUrl}): BillingService`.
There is no default Billing service or default business adapter registry.

[Application composition](../../packages/saas-server/src/composition/billing/index.ts) selects production adapters within the
request/task. It selects one primary session and injects BillingCommerceRepo, immutable catalog/bindings, the original clock instant,
resource/capacity/usage registrations, authority and lazy external capabilities. The
[Commerce runtime](../../packages/saas-server/src/modules/billing/commerce/runtime.ts) requires these dependencies; lower services never select
`env`, application composition, a default registry, a Stripe client or a Promotion service.
Stateless catalog/content bundles are selected separately and remain immutable.

The public subentries are [catalog](../../packages/saas-server/src/modules/billing/catalog/index.ts), [catalog content](../../packages/saas-server/src/modules/billing/catalog-content/index.ts),
[commerce](../../packages/saas-server/src/modules/billing/commerce/index.ts), [fulfillment](../../packages/saas-server/src/modules/billing/fulfillment/index.ts), [ledger](../../packages/saas-server/src/modules/billing/ledger/index.ts) and
[staff fact queries](../../packages/saas-server/src/modules/billing/queries/index.ts). Each index contains named exports only. Catalog
`schemas`, `pricing`, `resolve`, `drafts` and `registry` remain semantic pure entry files;
catalog content exposes its pure `registry`, `selectors` and `contracts` files directly, without
duplicating their exports through the bundled server entry. Fulfillment-summary remains a pure entry. Provider JSON SQL expressions live in the DB module;
source-closure descriptors live in Billing Repo for a caller-owned joint D1 batch. Client validation uses those pure schema/value files, never a server service factory.
The pure `commerce/bindings`, `fulfillment/selector`, `fulfillment/calendar` and
`entitlements/selector` files are also supported semantic entries. Pure native contract files
remain direct entries for value declarations and fixed protocol constants, including
`fulfillment/contracts::PROMOTION_SYSTEM_ACTOR_ID`; `ledger/values` retains pure canonicalization.
Trusted Promotion statement
composition uses `fulfillment/eligibility` to share its live-recipient predicate with the
guarded funding batch. Cross-domain integration fixtures may additionally inspect
`commerce/runtime`, `commerce/facts/normalize`, `commerce/facts/summary`, `commerce/facts/provider`,
`fulfillment/service`, `access/usage`, `entitlements/service`, `history/service` and
`adapters/access` to construct stored evidence or exercise native SQL transitions. Pure shared
test data remains in `catalog/tests/fixtures`; provider pagination helpers are also available to
the native acceptance driver. These fixture seams do not grant production callers general access
to private stores. Pure query constants and value declarations remain in `queries/contracts`
and its subject contract files; client code must not load the server reader barrel for values.

```mermaid
flowchart LR
  Entry[Page / API / Worker] --> App[Application composition]
  App --> Customer[BillingCustomer]
  App --> Usage[BillingUsage]
  App --> Source[BillingSources]
  App --> Staff[BillingAdministration]
  Customer --> Facts[Commerce / Fulfillment / Ledger]
  Usage --> Facts
  Source --> Facts
  Staff --> Facts
  App -. explicit ports .-> Dependencies[Access / D1 / clock / provider / Promotion / Analytics]
```

## Authority and dependency ownership

| Capability | Authority and effects |
| --- | --- |
| `service.customer.entitlements.getSummary`, `history.*` | `BillingAccess.authorize` derives live cookie/bearer identity, enforces audience/scope/member permission, and validates registered resource ownership before reads. Customer projections remove execution evidence and internal keys. |
| `service.customer.commerce.startCheckout` | Same live target with purchase intent; actor and fixed return URL come from composition. Exact product revision, quantity and request key remain receipt-bound. |
| `service.customer.entitlements.check/admitCapacity` | Current verified member/business admission; bearer use is refused by the access adapter. The business separately authorizes its operation. Only registered capacity admission atomically enforces its actual resource cap. |
| `service.usage.*` | Trusted durable execution owner. Rejects bearer principals; reservation and settlement retain original target, correlation, meter and quota periods. Provider/dependency failures throw, unknown outcomes preserve holds. |
| `service.sources.*` | Trusted Promotion delivery, with permanent Reward identity, original target/recipe/times, closure and absolute cumulative reversal. No staff or customer grant authority is created. |
| `service.workspaceLimits` | Trusted team business admission; returns the existing seat/project policy, preserving local recovery and legacy mirror facts. |
| `BillingTeamReader.getSummary` | Authorized local subscription mirror; provider I/O is unnecessary. |
| [BillingAdministration](../../packages/saas-server/src/modules/administration/billing/contracts.ts) | Separate live-staff capability. Its injected dependencies include current staff authority, workspace existence, the same resource registry and runtime. Billing core never imports staff wrappers. |
| [TeamBillingAdministration](../../packages/saas-server/src/modules/administration/team-billing-admin/contracts.ts) | Caller-authorized staff subscription impact and cancellation. Its factory requires a Repo, provider, native reconciliation and recorded-subscription settlement; queued retries retain the original subscription ID. [Teams application composition](../../packages/saas-server/src/composition/teams/billing.ts) supplies the required refresh effects. |

[Access ports](../../packages/saas-server/src/modules/billing/ports.ts) describe customer authority and checkout/recovery dependencies.
[The live access adapter](../../packages/saas-server/src/composition/billing/access.ts) retains audience → bearer scope → live session/team
policy → registered resource ownership ordering. The staff adapter uses the shared AdminIdentity
capability after the existing staff-session gate. Application read dependencies retain RSC caching;
mutation capabilities are never cached.

[Staff Action composition](../../packages/saas-server/src/composition/billing/administration.ts) exports
`createBillingAdminActionContext(): {billingDependencies: AdminBillingDependencies;
billingAdministration: BillingAdministration}`. The Action boundary calls it after admission for
each invocation. It creates the administration from the same dependencies object returned in the
context, sharing its runtime, original clock and injected Repo; the context itself is not cached.
Recovery, review and catalog Actions retain their native `{dependencies,input}` functions.

## Real business collection

`createBillingAdapters({resources,capacities,meters})` validates actual application registrations.
The template application has no arbitrary resource store, so its explicit arrays are empty.
A meter JSON alone grants no authority. For each resource kind, `getWorkspaceId({resourceId})`
loads the actual owner. Unknown kinds and mismatches fail closed. Register the same application
resource adapters for customer and staff capabilities.

Each exact usage collector loads immutable measured units from the durable execution result or
confirmed provider reconciliation. It must still work after resource deletion. Browser usage,
currency, mutable estimates and unverified provider payloads are not measurement evidence.
The collector's default meter revision applies only without an active purchased override;
conflicting active revisions return `meter_ambiguous`. Existing reservations retain their rate.

`CommerceRuntime.checkout` receives native Promotion `CheckoutDiscountService`, actor resolution,
customer creation, requested/configured availability, explicit provider scope, a lazy checkout
provider and Analytics hooks. Existing receipt replay precedes fresh-sale/provider gates.
`CommerceRuntime.recovery` receives a read-only provider factory; recovery can inspect or link
only the original account/population and never creates a Checkout Session. The original
purchase/admission link and source closure statements still execute in their joint D1 batches.
Signature-verified Stripe intake receives the actual SDK, pinned scope and Analytics projection
explicitly; history scan validates the supplied provider account before accepting evidence.

The reference entitlements remain off sale and grant nothing automatically. Explicit local grants
and trusted settlement remain usable without configured collection. Register real application
adapters at composition; no compatibility facade supplies missing dependencies.

## Durable execution and retries

1. Persist an authorized execution record before reserving. Its stable ID becomes `correlationId`; record target, initiating actor and intended business operation. Preserve the original maximum and exact meter. Use a stable request key such as `executionId + ":reserve"`.
2. Call `service.usage.reserve({...command,meter,businessOperation,upperBound})`. Check `ok` before performing work. Quota windows come from trusted active grant balances, never a caller-supplied window; overlapping windows fail with `quota_period_ambiguous`.
3. Durably link the returned `operationId` to that execution before dispatch. If a response/link write is lost, recover with the same request key or `usage.getOperation({target,requestKey})`; do not execute a second job or invent another charge key.
4. Record dispatch, then `markStarted` with a durable evidence reference. Extend the total admitted upper bound before incurring more usage. A fresh extension checks current admission; replay of the original reserve/extension uses its stored receipt first.
5. Persist the confirmed result. For a command without a receipt, `commit({...command,operationId,executionId,evidence})` invokes the registered collector. The actual usage must not exceed the admitted maximum; exact catalog pricing and pinned quota periods determine charges. Settlement preserves initial actor while recording the actual recovery actor on events.
6. If execution outcome is unknown, use `markUnknown` and reconcile. A timeout alone never releases a hold. `release` requires durable certification of never-started or stopped-without-billable-usage. Partly billable work goes through commit. Correction/refund is a separate staff/source reversal.

`BillingCommand` uses named fields: `target`, `actor`, `requestKey`, `reason`, `correlationId`; each reservation command also identifies `operationId`. Times in domain contracts are UTC milliseconds, units are safe integers, and request receipts bind exact scope/parameters permanently. Keep each phase's request key stable across retries. A changed payload returns `request_conflict`. Expected usage refusals are typed `ok:false/code`; dependency failures throw and must not be interpreted as insufficient funds. Preserve held state when the execution result cannot be proved.

An exact commit retry restores that command's stored result before collecting or pricing again,
even when the collector or original catalog entry is unavailable. Execution authority, target,
operation and correlation/execution identity are still checked. Ledger fills only omitted
`actualUsage` and `charges` from that same receipt's command, then compares the complete payload;
supplied measurements, actor, reason and evidence still bind exactly. The receipt's original
success or refusal is authoritative. A terminal operation alone provides no successful receipt
for another key. Existing receipts use the same format and need no migration. Commands without
a receipt still require trusted collection; dependency failures preserve the hold.

For an asynchronous settlement, load the stored target, operation ID and correlation/execution ID from the trusted job record; use a new phase-specific request key and a truthful system/provider actor. The recovery executor must not reconstruct target from the user's current selected workspace. `usage.getOperation` is a trusted recovery reader; customer callers use `history.getOperation`, which removes execution evidence and request/actor details.

## Reads, checkout and disabled billing

Platform staff use the [bounded query readers](../../packages/saas-server/src/modules/billing/queries/README.md) through explicitly injected staff capabilities. These stored-fact collections keep purchase, payment, effect and attempt identities separate and never trigger customer recovery; native purchases and legacy subscription mirrors retain their actual provenance and completeness limits.

History has one row per operation; its separate timeline shows ordered reserve/extend/start/commit/release facts and their exact charge snapshots. Customer projections omit internal reasons, actor IDs, correlation/request keys, provider payloads and execution evidence. Summary shows effective abilities and grant expiry; payment and fulfillment status are separate, including review-needed states. Cursors bind target and filters; use the original filters with `nextCursor` or start a new list without a cursor.

`commerce.startCheckout({target,productRef,quantity,requestKey})` derives actor and return URL; neither a browser return nor `payment:"pending"` grants rights. Retry the same parameters/key after an unavailable or lost provider response. Checkout returns only purchase ID, payment status and handoff URL; history returns safe purchase/fulfillment projections. A fake-provider durable checkout/replay is covered in the D1 suite above.

A purchased credit with `schedule.kind="payment_once"` belongs to the paid occurrence at the original purchase anchor. Later subscription invoices fund their own coverage and recurring effects; they never replan that once credit, extend its expiry or reverse it when only a renewal is refunded. A late original paid receipt still uses its original start and expiry. Original refund/replay uses the same permanent occurrence and existing reversal fences. Native subscription fulfillment requires the Checkout Session's actual original invoice and matching customer/subscription/mode before deriving its anchor; a missing original invoice is refused rather than inferred from the current renewal. One-time Checkout continues to use its own creation instant.

Public machine operations are declared in the [Billing platform contract](../../packages/saas-server/src/contracts/public/billing-platform.ts),
[team billing contract](../../packages/saas-server/src/contracts/public/billing.ts) and their Zod schemas. The stateless
[platform router](../../packages/saas-server/src/runtime/http/routes/billing-platform.ts) requires `context.billing: BillingCustomer`;
[team router](../../packages/saas-server/src/runtime/http/routes/billing.ts) requires `context.billingTeams: BillingTeamReader`.
Both require `context.operation: OperationContext` and use the shared `operationMiddleware`,
which awaits the same authorization Promise as transport admission.
`publicContractDomains` drives the canonical generated public router, Actions and client generation;
[public application composition](../../packages/saas-server/src/composition/public.ts) supplies request factories after admission.
Machine timestamps are ISO strings. There are no customer settlement, credit adjustment or grant endpoints.

When collection is unconfigured, native user/machine summary returns `enabled:false` while authorized local assets and history remain readable; checkout refuses. Promotion rewards and trusted settlement use local durable assets independently of Stripe readiness. `FEATURE_BILLING_CHECKOUT_ENABLED=false` stops fresh purchases while history, cancellation, existing checkout receipt recovery and trusted settlement remain available. The UI consumes the shared public configuration, and native commerce checks the switch after loading any existing receipt. No API call inherits another personal/shared workspace's rights or subscription.

Finite newcomer rewards use the [Promotion reward service](../../packages/saas-server/src/modules/promotion/rewards/service.ts) and its [design and actual reference packages](../promotion/rewards.md). Promotion persists each one-time occurrence and total budget before Billing delivery; no fake paid subscription or separate promotion wallet is created. Source grant/reversal functions are trusted server boundaries outside the customer capability.

[Team-plan entitlement policy](../../packages/saas-server/src/modules/billing/entitlements/team-plan.ts) owns subscription-based access and the existing grace period. [Subscriptions](../../packages/saas-server/src/modules/billing/subscriptions/service.ts) owns D1/Stripe reconciliation; [prices](../../packages/saas-server/src/modules/billing/subscriptions/prices.ts), [items](../../packages/saas-server/src/modules/billing/subscriptions/items.ts), [webhook dispatch](../../packages/saas-server/src/modules/billing/subscriptions/webhook.ts) and the pure [lifecycle policy](../../packages/saas-server/src/modules/billing/subscriptions/model/lifecycle.ts) keep their existing semantic entries. They are Billing responsibilities, separate from generic utilities. Server adapters remain server-only; the lifecycle and entitlement selectors remain browser-safe.


## Persistence ownership

[Billing Repo](../../packages/saas-server/src/modules/billing/repository/README.md) declares explicit persistence interfaces and implements stored-fact reads, mapping, conditional writes and atomic batches. Ledger receives BillingLedgerRepo; subscription orchestration receives BillingSubscriptionRepo and an explicit provider getter. Domain factories never acquire DB resources or import ORM/table types. [Subscription application composition](../../packages/saas-server/src/composition/billing/subscriptions.ts) retains the cached read and native lifecycle API.

Ledger builds semantic financial intents, then Repo commits the receipt, balance/version guards, grants, buckets, operations, allocations, ledger entries and events together. Its NOT NULL receipt guard converts a zero-row required update into whole-batch rollback. Exact receipt replay and twelve-attempt replanning remain domain decisions. Checkout recovery commits its original purchase/admission link guards, staff receipt and logical audit together. Promotion joint source closure uses Billing Repo descriptors within the existing owning batch.

Commerce owns provider proof, sequencing, financial effect selection and lost-response recovery. Fulfillment owns fixed effect planning, source-target verification, attempt policy and original-source reversal. Staff services validate requests and retain catalog/current-asset/exception interpretation; Repo returns bounded stored-fact pages and projections. Moving SQL does not transfer these service responsibilities.
