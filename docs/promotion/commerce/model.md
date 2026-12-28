# Promotion commerce

> [文档地图](../../README.md)

Commerce owns Stripe resource preparation, cash discounts, payment/refund evidence and referral rebate decisions. Promotion Core owns immutable campaigns and atomic claim/budget admission; Engagement fixes referral attribution and enrollment; Rewards/Billing owns the resulting assets. Analytics remains an observer and never qualifies a payment.

Native entry points are linked below. Services are implemented against D1 and the installed Stripe SDK; focused pure/fake-provider tests verify the selected cases. Real D1, application journeys and real Stripe acceptance remain the coordinated integration owner's responsibility. No real Stripe resource was created during implementation.

| Capability | Native contract and implementation |
| --- | --- |
| One-stop Coupon/PromotionCode lifecycle | [`discounts/resources/contracts.ts`](../../../packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts), async [`createApplicationDiscountResourcesService`](../../../packages/saas-server/src/composition/promotion/discounts.ts), [operations and recovery](resources.md) |
| Shared discount preview/admission | [`discounts/checkout/contracts.ts`](../../../packages/saas-server/src/modules/promotion/discounts/checkout/contracts.ts), [`createApplicationCheckoutDiscountService`](../../../packages/saas-server/src/composition/promotion/index.ts), [two entrances](checkout.md) |
| Trusted money/refund evidence | [`commerce/facts/contracts.ts`](../../../packages/saas-server/src/modules/billing/commerce/facts/contracts.ts), [`createTrustedPaymentReader`](../../../packages/saas-server/src/modules/billing/commerce/facts/reader.ts), [provider normalization](facts.md) |
| Customer order projection | [`orders/contracts.ts`](../../../packages/saas-server/src/modules/billing/commerce/orders/contracts.ts), [`readPurchaseOrderFacts`](../../../packages/saas-server/src/modules/billing/commerce/orders/runtime.ts), [expected versus actual](orders.md) |
| Referral payment decision | [`referral-payments/contracts.ts`](../../../packages/saas-server/src/modules/promotion/referral-payments/contracts.ts), [`selectReferralPayment`](../../../packages/saas-server/src/modules/promotion/referral-payments/policy.ts) |
| Production rebate recovery | [`ReferralPaymentRecovery.reconcile` / `.recover`](../../../packages/saas-server/src/modules/promotion/referral-payments/recovery.ts) |

## Resource and discount model

A Coupon is an immutable discount recipe; a Promotion Code is a separately constrained admission code; a Stripe Discount is its actual application. Local bindings retain provider/account/test-live scope and the exact campaign revision/rule identity. Editing terms requires a new resource version. Daily operations create, inspect, import, disable, sync and recover resources inside this application's admin service. Credentials follow the existing setup/configuration path.

Resource preparation persists operation identity and stable provider keys before any external write. Coupon recovery has a deterministic remote ID; code recovery performs bounded metadata/identity reconciliation. A timeout is unknown. After the safe provider retry horizon, absence or incomplete search is not permission to create again. `needs_attention` remains visible until an operator can prove the result. A disabled code does not remove existing subscription discounts.

`readApplicationDiscountResourcesContext` composes the native context loader with the authenticated account/mode for read-only display and paginated same-scope ready Coupon choices. Product choices combine existing Catalog/provider bindings with verified configured legacy Prices. Operators select these local choices; advanced remote IDs remain an import path. Campaign-entry forms carry the exact campaign/revision/rule context rather than asking operators to reconstruct it.

The supported Checkout contract applies one cash discount. A selected code passes the actual `promotion_code`, preserving customer, first-transaction, expiry, minimum amount and redemption restrictions. An automatic coupon does not stand in for a code. Base annual pricing remains the original product price; it is never mislabeled as a promotion.

Campaign windows admit new discount purchases. An admitted checkout fixes its terms and explicit session creation/payment grace. Pausing or ending the campaign does not prove an earlier Session or asynchronous payment cannot succeed. Native Checkout and legacy Subscription/PaymentElement creation use this shared decision and retain their respective GA hooks.

## Payment evidence

Canonical payment identity is provider/account/mode plus invoice or PaymentIntent identity. Webhook IDs and line IDs remain evidence identities; multiple lines/events do not consume several first-payment slots. Facts preserve actual currency/minor units, gross, discount, tax, credit/balance adjustments, cash received, line provenance, actual discount objects, refund identities and completeness separately.

Completed zero-charge purchases can fulfill promised product rights but have zero cash rebate. Pending asynchronous payment is not paid. Historical amounts, paid time, unknown product mappings, incomplete pagination and ambiguous partial-refund allocation require review; the system does not reconstruct money from present prices. A whole-customer historical scan has a persisted continuation and explicit completeness fence. Old one-time Checkout objects without retained signed paid time remain review even after their existence is discovered.

## Referral rebate terms

At first verified enrollment Engagement freezes campaign revision, rule, buyer personal workspace, beneficiary personal workspace, `startsAt` and `paymentsUntil`. The latter is `startsAt + paymentWindowSeconds * 1000`, independent of the campaign's acquisition end. Core checks this persisted payment deadline again when admitting a fact. Closing new enrollment does not cancel an already accepted rebate promise.

`ReferralPaymentRule` supports:

- `fixed_package`: a fixed Catalog package/revision, quantity, budget and validity.
- `amount_ratio`: one currency, integer package quantity numerator per minor-unit denominator, maximum quantity per payment, budget units per quantity and validity.
- `firstPayments` from 1 to 100, explicit eligible product revisions, bounded payment window/wait and whether cash discounts may combine.

For example, `quantityNumerator: 1, minorDenominator: 100` grants one package quantity per 100 units of the selected currency's minor unit. This is not automatically one unit per dollar for every currency. The package may define one credit per quantity or another fixed amount; Commerce does not reinterpret its contents.

All division uses integers and rounds down. The per-payment cap applies before budget multiplication. A ratio refund recomputes the retained award from remaining eligible cash, including the cap. A fixed-package refund retains `floor(originalQuantity * remainingCash / originalCash)`. The reversal target is `originalQuantity - retainedQuantity`; repeated partial refunds therefore reverse the cumulative difference without independent rounding drift.

Chronological first-N selection uses paid time and canonical identity. Refunded payments retain their original ordinal. A late earlier payment that changes an existing award's position requires review; the service never silently reassigns the slot. Missing history or disputed/uncertain amounts also requires review. Multi-product payments need complete eligible-product attribution; a mixed known/unknown amount is not prorated by assumption. Shared workspaces have no automatic referral beneficiary.

## Durable award and recovery

```mermaid
flowchart LR
  F[Verified monetary fact] --> H[Complete payment history]
  H --> P[Pure rebate selector]
  P --> D[D1 decision and provider pin]
  D --> C[Core claim and budget reservation]
  C --> R[Pending original Reward]
  R --> B[Billing grant at fixed due time]
  F --> X[Cumulative reversal or source hold]
  X --> R
```

The receipt identity excludes campaign revision, so editing a campaign never opens another reward for the same source/beneficiary. D1 pins a provider scope per enrollment and conditions the actual receipt insert on that pin. Version comparisons stop concurrent stale writes. The original award and cumulative reversal high-water survive later review decisions.

Core repeats the exact rebate receipt identity, version, source, target and award predicate in its conditional claim insert. A stale worker cannot issue a new reward after a newer refund/review decision. Existing request replay remains available before this guard. When an admission response was lost, review recovery reads the original claim by the durable receipt's request key and holds that original source. An initially partially refunded award starts blocked with `source_hold_pending`, preventing delivery before its reversal policy runs.

Waiting awards reserve their full original budget through Core before Billing issuance. A full refund before issuance closes the original reward/source. A partial refund against an issued credit-only package targets only the original source's available credits. Held, consumed, expired or mixed noncredit effects remain visible as unrecovered/review; unrelated balances are untouched. A partial refund before issuance or later uncertain evidence holds the original source so the scheduler cannot issue the gross award while review is pending. Such a hold is not automatically cleared by retry.

An earlier review with no admission does not permanently block a later verified positive award. Reconciliation may reserve that waiting award after the evidence resolves; Billing still waits until the original paid-time maturity. A first observed full refund cannot create a gross reward.

`recoverReferralPayments({database?, now?, limit?})` handles up to five buyers and twenty decisions per buyer per call. It discovers durable payment snapshots with missing/newer rebate receipts, due waits and retries. A separate D1 last-attempt record orders buyer retries fairly before provider reads. Provider work is read-only and bounded: historical continuation processes five objects per page, with an additional restart page when a newer paid time exceeds the coverage fence. Local history loads at most ten pages of one hundred payments; exceeding the cap produces incomplete-history review. Resource-creation recovery is an explicit admin action, not this scheduler's job.

The parent scheduler must isolate this recovery failure from onboarding and reward delivery. Webhooks may trigger `reconcileBuyerReferralPayments`; a lost wake-up remains recoverable from persisted snapshots. Core admission, Billing grant, hold and reversal retain their own permanent source/request receipts.

## Validation and remaining evidence

The [payment transition review](../verification/payments.md) maps native states, guards, replay, boundaries and concurrency to named evidence, including the combined welcome/discount/rebate/refund scenario. Its execution record distinguishes focused units, parent-coordinated D1 results and remaining generated-client, browser and real-provider acceptance.

The focused tests cover resource reply loss, code restrictions and provider reconciliation, shared discount policy/replay, monetary normalization/free/async payment, pagination and refund integrity, rebate first-N/wait/integer rounding and lost effect responses. Actual D1 concurrency tests for rebate provider pin/CAS are written at `tests/integration/promotion-referral-payments.test.ts` for the coordinated window. This work runs no migrations, global checks, deployment or real provider writes. A passing fake adapter test does not establish real Stripe account permissions, enabled methods or end-to-end checkout acceptance.
