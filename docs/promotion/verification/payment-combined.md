---
schema: document
status: active
description: PB-COMBINED-01 real-D1 source and bounded verification evidence.
---

# PB-COMBINED-01 Commerce composition

> [文档地图](../../README.md) · [领域入口](README.md)

Worker: `promo-commerce-proof-nuhuvo`; parent: `nonovi`. Assignment: [payments/combined.md](../../../.controller/promotion/verification/payments/combined.md).

Status: **SOURCE COMPLETE; parent focused and full D1 4/4 passed**. The combined test and helper are frozen with their original expected decisions. This worker did not run D1, provider operations, migrations or global checks. Parent owns runtime execution and final acceptance. The passed full chain precedes the latest nine-path media/navigation delta; default parallel/sharded D1, browser, real-provider and fallow acceptance remain separate.

The test uses the installed Catalog, actual D1, native campaign/resource/Checkout/Engagement/Commerce/referral/Core/Rewards/Billing services. Only Stripe HTTP responses are synthetic. Configuration enables the isolated scenario; internal services are not mocked. The HTTP replacement refuses every unhandled request rather than forwarding traffic.

| Transition | Required relational invariant |
| --- | --- |
| Draft → Coupon uncertain → recover → code ready → bind → publish | Original resource operation, metadata, request and provider key survive; one external object |
| Referral registration → first verification → welcome + payment enrollment | Buyer's welcome and referrer's rebate use separate fixed personal targets; both onboarding and payment stacking permissions are explicit |
| Checkout admission → purchase → paid invoice | One code-backed discount; expected snapshot differs from independently supplied actual money evidence |
| Complete history → waiting receipt → Core claim/reward → Billing grant | Original invoice identity/ordinal, enrollment revision/deadline, budget and reward source remain joined |
| Partial refund → duplicate → full refund | Cumulative reversal touches the original reward only; unrelated grant and buyer welcome remain conserved |

Native contracts: [Commerce](../../../packages/saas-server/src/modules/billing/commerce/contracts.ts), [money](../../../packages/saas-server/src/modules/billing/commerce/facts/contracts.ts), [resources](../../../packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts), [Checkout](../../../packages/saas-server/src/modules/promotion/discounts/checkout/contracts.ts), [Core](../../../packages/saas-server/src/modules/promotion/contracts.ts), [rebates](../../../packages/saas-server/src/modules/promotion/referral-payments/contracts.ts), [Rewards](../../../packages/saas-server/src/modules/promotion/rewards/contracts.ts), [Billing](../../../packages/saas-server/src/modules/billing/fulfillment/contracts.ts). Scenario basis: [canonical example](./scenarios.md#pb-combined-01), [discounts](../playbooks/stripe-discounts.md), [referrals](../playbooks/referrals-and-rebates.md).

## Authored cases

Source: [promotion-commerce-scenarios.test.ts](../../../tests/integration/promotion-commerce-scenarios.test.ts); synthetic transport: [promotion-commerce-fixture.ts](../../../tests/integration/helpers/promotion-commerce-fixture.ts). Four cases are selected:

1. `PB-COMBINED-01/PB-REFUND-01/PB-RECOVERY-01: welcome, adopted code and frozen rebate conserve original D1 assets` — create/publish three actual campaigns; recover an uncertain Coupon under its original operation/key; create and bind a code; real referral account/first-verification batch and personal enrollments; welcome fulfillment; lose/replay native Checkout reply with identical provider body/key; refuse a second admission at the last local slot; retain an actual unknown-cash invoice as review with no rebate claim; finish provider history; independently normalize confirmed cash; deduplicate a paid event; project expected/actual order facts; reserve the waiting rebate's full budget through Core; block early issuance; publish conflicting later terms and end acquisition; issue the original reward at its original due time; join Reward → fulfillment → grant → source → bucket → ledger; apply cumulative partial/full refunds on that same grant while conserving an unrelated referrer grant and the buyer's welcome source.
2. `PB-COMBINED-01: duplicate identity, first-N, exact deadline and mapped mixed products` — replay the same canonical invoice under two event IDs and prove three provider observations collapse to one history payment; persist a separate eligible legacy invoice as ordinal 2 and assert `ineligible/payment_limit`; resolve both Catalog-mapped prices on a mixed legacy invoice and assert two product refs plus `review/unknown_amount`; persist a payment exactly at the enrollment's exclusive `paymentsUntil` and assert `ineligible/outside_terms` after a D1 history scan complete through that timestamp. Only the original payment creates a claim and reward.
3. `PB-COMBINED-01: one denied stacking side excludes the cash rebate` with `discountCombinesWithReferral:false, rebateCombinesWithDiscount:true` — persists `ineligible/discount_excluded`, no rebate claim/reward; welcome still grants.
4. The same named case with `discountCombinesWithReferral:true, rebateCombinesWithDiscount:false` — proves the other frozen permission is independently required.

The selected sale is an actual monthly subscription from the current Catalog; the gift is an actual workspace credit-only, explicit, payment-once package with sufficient unit bounds. Current definitions resolve to the documented seven-day credit unit and paid monthly product. Forks without suitable definitions skip these cases; IDs, currency, credit amount and expiry are derived, not copied from template names. The scenario deliberately supplies a paid invoice and captured charge, including coverage; `trialDays` is never treated as proof of cash.

The configured business terms are a one-time 30% cash discount with finite Coupon and PromotionCode limits of 10 and a finite redeem/expiry timestamp, welcome quantity 100, one first-payment rebate slot, 90-day enrolled payment window and seven-day wait, ratio one package per ten minor units capped at 1000. The valid payment happens after acquisition closes but before the original enrollment deadline. The rebate campaign budget equals the original award; partial/full refunds preserve that original reservation rather than reopening budget. Explicit `price_synthetic_pb_*` fixture IDs populate the native monthly plan/add-on price environment keys before collection and again in every scenario setup; the native price resolver then maps them to the current Catalog. No external price configuration or root credentials are required. The mapped-products case skips only if no eligible and distinct same-currency Catalog definitions exist. Each synthetic run has a distinct provider scope/customer. The lazy SDK captures a stable forwarding fetch, which routes to the current test's HTTP transport and refuses access outside that test.

## Evidence and handoff

| Check | Actual result |
| --- | --- |
| File-only `pnpm exec oxlint tests/integration/promotion-commerce-scenarios.test.ts tests/integration/helpers/promotion-commerce-fixture.ts` | Passed, exit 0 |
| Focused TypeScript syntax and semantic diagnostics, repo options, two owned sources plus six local declaration files including Worker declarations | Passed with 0 diagnostics using the installed TypeScript 5.9.3 API |
| `rg -n '[\t ]+$'` over the two sources and this report | No matches; no trailing whitespace |
| Parent integration run before currency repair | `/tmp/xsaas-promotion-final-validation-20261101/integration-2.log` recorded four combined assertion failures: unknown cash expected `review/unknown_amount` but received `review/currency_mismatch`; the eligible payment expected `waiting` with a reward but remained `review` without one; both denied-stacking variants expected `ineligible/discount_excluded` but received `review/currency_mismatch`. The same log had an unrelated API throttling timeout. |
| Currency and order repairs | Commerce normalizes provider currency to uppercase (`USD`); the referral-payment runtime now lowercases that trusted currency when projecting `ReferralPaymentEvidence`, matching the lowercase campaign rule and strict policy comparison. Parent reports the focused currency regression passed 5/5, including rejection of an actual `JPY` mismatch. `/tmp/xsaas-promotion-final-validation-20261101/integration-repairs-1.log` then passed three of four combined cases; the remaining order comparison was `not_comparable` because no provider-proven original Checkout Session ID was attached to the invoice snapshot. The fixture already exposes the exact invoice/session/subscription link. Parent's following run reached `match`, resolving this blocker without source or assertion changes. |
| Earlier full parent integration | `/tmp/xsaas-promotion-final-validation-20261101/integration-3.log`: 897 passed, 2 failed, 2 skipped across 84 files. Three of four combined cases passed. The main path passed the order comparison and advanced to test line 147, where `admissionAttempted` was expected `true` but remained `false` after an earlier `review/unknown_amount` receipt. |
| Remaining receipt cause and focused repair | Parent traced the failure to the referral service preserving the prior `false` value after a later valid retained award. Parent reports a focused service test reproduced 8 passed / 1 failed before the monotonic `priorAttempt || valid retained award` fix and passed 9/9 afterward, including review-to-waiting with stable `availableAt`/delay and a first-seen fully refunded payment with no admission. The combined source expectations remain unchanged. Parent's post-fix focused D1 passed all four cases as recorded below. |
| Parent post-fix D1 | `/tmp/xsaas-promotion-final-validation-20261101/integration-receipt-and-cms-fixed.log`: combined 4/4 and native Stripe adapter 12/12 passed; with separately owned CMS lifecycle 10/10, the selected three files passed 26/26 in 22.36s, exit 0. Original paid-time maturity, budget reservation, complete reward/source/grant chain, unrelated balances and cumulative partial/duplicate/full refunds all passed without changing this test/helper. Analytics projection stderr remains separate. |
| Parent full chain before later media/navigation delta | `lint-5.log` and `typecheck-4.log`: exit 0. `unit-5.log`: 450 files passed, 4674 tests passed, 24 conditional skips, zero failures (99.74s). `integration-4.log`: 84 files passed, 902 tests passed, two skips, zero failures, `--maxWorkers=1` (448.83s); combined 4/4 and native Stripe adapter 12/12 passed again. The later seven product paths and two new media-search test paths are parent-unrun; earlier full failures remain retained. |
| Integration, global lint/typecheck/unit/build/Vinext/E2E/fallow | Not run by this worker, per assigned boundary. Parent logs above establish the stated pre-delta scope; they do not establish browser, real-provider, fallow or default parallel/sharded D1 acceptance. |
| Live Stripe, migrations, production source/schema changes, SDK/browser journeys | Not performed |

No defect was found in the assigned test or fixture. Native factories and the existing fetch-based Stripe SDK suffice; no internal method or D1 mock was introduced. The parent currency and invoice/session provenance fixes resolved their failures without changing fixture currencies or expected decisions. The remaining combined failure was a production receipt-state regression. The corrected source passes all four combined cases against actual D1/Workers in both parent focused and full runs, including all downstream assertions. The full result precedes the latest nine-path media/navigation delta and uses one D1 worker; it does not establish that delta, default parallel/sharded execution or real-provider/browser acceptance.

The parent owns further full-suite execution in its isolated window using the existing integration runner/config. This worker has not run the command:

```sh
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/promotion-commerce-scenarios.test.ts
```

Remaining coverage belongs to the parent/sibling adapter sources: zero-charge money, late earlier payments, concurrent last-slot/budget races, exhausted-budget refusal, disputes/consumed or held assets, 23-hour recovery horizon, other discount restrictions, webhook signature ingress, generated clients and browsers. This combined source proves only the stated sequence and assertions when executed; it does not substitute for those cases or for live Stripe acceptance.
