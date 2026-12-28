---
schema: document
status: active
description: Trusted Stripe paid/refund snapshots, history reconciliation and evidence limits.
---

# Commerce payment facts

> [文档地图](../../README.md) · [领域入口](README.md)

The native contract is [facts/contracts.ts](../../../packages/saas-server/src/modules/billing/commerce/facts/contracts.ts). Monetary facts and entitlement coverage facts have separate identities: one invoice is one payment even when it has several lines or webhook events. A one-time payment uses its PaymentIntent; a free Checkout without one uses its session. Every identity includes Stripe account and test/live mode. An invoice-backed Checkout uses the invoice identity, preventing duplicate cash.

## Server APIs

| Entry | Use |
| --- | --- |
| `createTrustedPaymentReader({runtime?}).getPayment({paymentId})` in `facts/store.ts` | Merge immutable observations for one canonical payment. Trusted server use; authorize before exposing a customer projection. |
| `reader.listPayments({buyerId,scope?,limit?,cursor?})` | Stable payment-ID pagination, maximum 100 identities per page. Pass the enrolled provider scope. Returns `historyComplete` and `completeThrough`; exhaust all pages before a first-N decision. |
| `syncBuyerHistory({buyerId,runtime?,stripe?,restart?})` in `facts/history.ts` | Resume one page of at most five invoices or sessions. Repeated calls eventually return `complete` or `review`. `restart:true` starts a fresh scan. Only proven personal-workspace customers are scanned. |
| `handleCommerceStripeEvent({event,runtime?})` in `commerce/stripe.ts` | Signature-verified webhook entry; validates account/mode and records money before native coverage dispatch. Legacy money works with an empty catalog binding list. |
| `mergePaymentSnapshots({snapshots,complete})` in `facts/summary.ts` | Shared projection for readers/orders. Truncated reads pass `complete:false`. Refund high-water marks and dispute evidence survive delayed observations. |

The reader does not award anything. Referral policies consume the retained buyer, target, exact catalog references, currency, eligible cash/refund amounts, actual discount presence, paid time and completeness. `pending`, `failed` and `free` are separate monetary states. Free Checkout completion fulfills native coverage when signed status is `complete`, payment status is `no_payment_required`, and both signed/current totals are zero; cash remains zero.

An established async failure remains visible across later pending observations until settled success is proved. Free and paid receipts both reconcile provider cash against their total; contradictory positive or unknown cash on a free receipt requires review rather than eligible cash.

## Invoice failure and recovery

The same composite webhook entry records Commerce money before refreshing the legacy subscription mirror for `invoice.paid`, `invoice.payment_failed` and `invoice.payment_action_required`. It uses the existing authenticated account/mode, bounded lines/cash reads and durable purchase/customer/subscription ownership. Intake errors propagate for provider retry before legacy projection.

| Signed event | Monetary snapshot | Native fulfillment |
| --- | --- | --- |
| `invoice.payment_failed` | `failed`, null `paidAt` and eligible cash/refund | No coverage fact, purchase-status downgrade or grant |
| `invoice.payment_action_required` | `pending`, null `paidAt` and eligible cash/refund | No coverage fact, purchase-status downgrade or grant |
| Later `invoice.paid` for the same invoice | Existing paid/free normalization and financial checks | Existing original purchase and invoice-line coverage |
| Duplicate or late failed/action event after paid | Nonpaid observation; settled projection stays paid | No additional coverage/grant |

`recordStripeInvoice` and `normalizeInvoicePayment` accept `unsettledState: "failed" | "pending"` for signed nonpaid observations. This state cannot assert settlement. Current provider reads may already show payment or refunds when a failure delivery arrives; those observed amounts are retained, while the attempt's settlement time and eligible amounts remain null. All nonpaid normalized snapshots have null eligible cash/refund. The later paid path still requires its original financial, allocation and provenance evidence. A review observation cannot manufacture missing proof.

Canonical identity remains account/mode/invoice, independent of attempt, event or line. Immutable event receipts and the existing settled-first merge preserve paid time and refund/dispute evidence across duplicate and late delivery. The original invoice can retain its uniquely proved Checkout Session; renewal invoices retain null Session and the same purchase/subscription/customer. No replacement purchase or invoice is created to recover payment.

Referral runtime filters to paid projections before canonical ordinal selection. A failed/action attempt consumes no paid slot and creates no rebate receipt or grant. Under frozen N=2, the first and second paid invoices occupy ordinals1/2; the same third invoice's recovery is `payment_limit`, including after late failure replay. Webhook presence alone does not prove complete first-N history: the existing bounded history fence is still required. Purchased-credit `payment_once` and recurring coverage selection remain in the existing Billing selectors.

The [P3 source Task](../../../.controller/promotion/verification/payments/p3-source.md) records focused state/dispatch evidence and the unexecuted real-D1 adapter example. Provider decline/SCA, signed redelivery, actual D1 fulfillment/rebate/ledger composition and clock-driven recovery remain parent-owned runtime checks.

### Sandbox original-event verification and clock time

The private [event/time followup Task](../../../.controller/promotion/verification/payments/event-version-time.md) contributes verification-only corrections to the existing [renewal contract](../verification/payment-renewal.md#original-event-version-and-time-domains). The production monetary reader/normalizer and settled-first projection retain their existing behavior.

P2/P3 verification shares `assertSandboxInvoiceEvent` for raw original event scope and `assertSandboxRecoveryEvents` for the failure/action/paid selection used by provider and native paths. Request/client API pin, immutable original event api_version, event wall creation/read time, and Test Clock invoice/paid/coverage time are independent values. An event version differing from the GET pin is supported when the original invoice/Customer/subscription graph and state are proved. Modern parent and legacy subscription links are read without rewriting the original event; conflicting links fail. Event.created is bounded by the owned wall run/read, and provider paid_at is bounded by its own invoice/coverage/clock. A clock-future invoice does not require a future wall event creation time.

A local replay re-fetches the exact original event, authenticates the request account/test scope, checks unchanged raw version/time/body and applies the same event proof before signing. Original listener delivery remains separate evidence. Historical failed/action raw snapshots must still be open/zero-paid/null-paidAt even after current GET reads the same invoice paid; later paid money remains canonical under the existing merge. Normalization retains actual event wall time and captured wall observation time; the native fixture's verified clock-derived service time is explicitly separate. Complete history, original first-N ordinal, source/grant counts, refund high-water, retry/cancellation and every ledger guard remain unchanged.

The original renewal-r2 failure is preserved; its canceled run is ended. This contribution and its authored regressions are private SOURCE, UNEXECUTED, and do not prove actual decline/SCA, original delivery, D1 composition or P2/P3 acceptance. Main owns absorption and the sole check/provider window.

## Monetary decisions

All amounts are safe integers in the provider currency's minor unit; currency is uppercase ISO notation. No price-to-currency conversion or currency exponent is inferred. Gross, discounts, tax and totals come from the actual invoice/session and its fully paginated lines. Cash comes from paid InvoicePayment allocations matched to captured charges, or the Checkout PaymentIntent's successful charge. An external payment record, shared-charge allocation, customer/mode mismatch, missing receipt or inconsistent amount requires review.

Eligible cash excludes actual tax and shipping. Customer credit balances, credit notes, pretax credit grants and prorations retain the observed amounts but do not produce guessed eligible cash. Unknown credit allocation is `null`. Inclusive/exclusive tax and line totals must reconcile to the actual order total; unsupported combinations remain review. Actual Discount, Coupon and PromotionCode identities are retained separately; an unexpanded discount cannot establish eligibility.

Full cash refunds reverse the entire known eligible amount. A partial refund is allocated automatically only for one line with zero tax, shipping and credit. Multiple-line or tax allocations require review. Every listed refund retains its ID, charge, status, amount and provider creation time; successful refund totals must reconcile to the charge's cumulative refund amount. Pending refunds block eligibility. Disputes retain IDs and force review; closing/winning a dispute does not silently restore rewards or erase its history.

Native money is associated with the durable purchase and personal workspace owner, never the acting user's current selected workspace. Extra/mismatched product, price or quantity lines require review. Legacy subscription invoices resolve ownership through the retained Stripe customer, including earlier subscriptions for that customer. Their exact observed prices and monthly/yearly interval are resolved through the shared legacy catalog mapper. Unknown/rotated prices remain review; current list prices never supply actual money. Shared workspaces have no implicit buyer attribution and require an explicit policy.

`discountAllowsReferral` reads the original adopted purchase/admission's `combinesWithReferral`, matched to actual Coupon/PromotionCode identities. Legacy lookup uses the linked subscription, customer and provider scope. No actual discount yields `true`; an external/unrecorded or unmatched discount policy is `null`. Current campaign settings never rewrite that permission. The referral policy must also permit combining from its own frozen side.

## Completeness and recovery

The D1 tables `commerce_payment_snapshot` and `commerce_payment_history` are owned by the shared Promotion schema. Snapshots are immutable by scoped payment/event identity. A replay cannot rewrite a prior receipt; a subsequent provider event or restarted history scan contributes a new observation. Provider failures throw for retry. Missing/unprovable evidence is stored as review.

History scans enumerate both invoice and Checkout collections for every proven retained customer, with a cutoff before the current provider timestamp second. Receipts are saved before cursor advancement; a per-scan `scanId` prevents a stale page from advancing a restarted scan. Completeness becomes true only after every customer/collection is exhausted. Unlinked historical purchases, unowned paid objects, missing customers, stalled cursors or scan limits cannot establish first-N eligibility. Consumers require `completeThrough >= candidate.paidAt` and must keep unknown paid times under review. Older one-time Checkout sessions without a retained signed completion time remain review; invoice history uses Stripe `status_transitions.paid_at`.

Provider pagination is capped at ten pages of 100 objects per collection. A payment supports at most ten paid cash receipts and twenty distinct legacy price identities; excess enters review. A scan supports twenty retained customer identities. Reader limits are 500 observations per payment, or 5,000 observations per page; a truncated projection cannot report completeness. These limits bound work rather than proving absence outside the retained evidence.

The native provider applies exactly one admitted `promotion_code`, or the admitted Coupon when no code exists, through the shared checkout selector. It preserves the pinned expiry and idempotency key. An existing durable customer omits the mutually exclusive `customer_creation`. An uncertain request older than the shared 23-hour retry horizon stops for reconciliation; it never rotates the key or creates a replacement order automatically.

Native coverage reversal now selects a proved full reversal ahead of an earlier partial review receipt. A full dispute takes precedence over an equivalent full refund; cumulative amount then event time gives deterministic ordering. Reversals with no amount/allocation proof retain grants for review. Existing GA checkout, invoice, refund and subscription-end hooks remain attached to their original paths.

## Verification boundary

The subsequent [payment transition review](../verification/payments.md) records the executed boundary/state regression tests, the two normalization/projection corrections and authored real-D1 scenarios separately from this original implementation evidence.

Focused units passed: 33 tests across three files. They use pure policies and fake Stripe providers, including execution of the actual monetary adapter against fake persistence. They cover canonical identities, actual discount identities and frozen referral consent, tax/credit/unknown amounts, free/asynchronous Checkout, refund pagination/allocation, dispute evidence, stale snapshots, native checkout parameters and retry horizon, full-over-partial reversal selection, history receipt-before-checkpoint ordering and incomplete history rejection.

Real D1 concurrency, generated migrations, full webhook fixtures, global checks and live Stripe behavior belong to the coordinated integration window. Existing entitlement-only fake providers need current monetary Invoice/Session fields plus InvoicePayments, PaymentIntents, Refunds and Disputes readers. No real provider writes, migration generation/application, deployment or global checks are performed by this worker.
