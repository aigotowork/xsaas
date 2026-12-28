# Purchase order facts

> [文档地图](../../README.md) · [领域入口](README.md)

The order projection separates the initial expected checkout discount from actual immutable payment evidence. It reads D1 only and never looks up today's catalog price or calls Stripe. Missing amounts remain `null`; a verified actual zero discount is `discountState="none"`.

The native types are [orders/contracts.ts](../../../packages/saas-server/src/modules/billing/commerce/orders/contracts.ts). The pure [selector](../../../packages/saas-server/src/modules/billing/commerce/orders/selector.ts) reuses `facts/summary.mergePaymentSnapshots` to preserve settled state and cumulative refund/dispute evidence. The injectable [reader](../../../packages/saas-server/src/modules/billing/commerce/orders/reader.ts) performs one store read for a purchase page; [runtime.ts](../../../packages/saas-server/src/modules/billing/commerce/orders/runtime.ts) supplies the D1 query.

```ts
const orderFacts = await readPurchaseOrderFacts({
  purchases: authorizedPurchases,
  runtime,
});
const facts = orderFacts.get(purchase.id);
```

Import `readPurchaseOrderFacts` from `@xsaas/saas-server/modules/billing/commerce/orders/runtime.ts`. It accepts at most 100 distinct, already-authorized `Purchase` objects and returns `Map<purchaseId,PurchaseOrderFacts>`. Empty pages skip I/O; oversized or duplicate-ID batches are refused before reading. The existing purchase history service supplies each row's `orderFacts` through the checkout owner's integration. Customer rendering uses that existing authorized response instead of querying again.

## Semantics

| Field | Meaning |
| --- | --- |
| `expected` | Fixed initial checkout currency, gross subtotal, discount, subtotal after discount, and Coupon/PromotionCode identity. `null` means no recorded valid expectation, including historical purchases. It does not imply zero discount. |
| `payments[]` | One item per canonical economic invoice/payment, with merged immutable observations. Subscription renewals remain separate entries. |
| Actual monetary fields | Gross, discount, tax, total, credits, cash and cumulative refunds remain separate minor-unit values. Unsafe, missing or unallocatable amounts are `null`. No computed cash or lifetime order total is added. |
| `discountState` | `unrecorded` for an unknown amount; `review` for incomplete evidence; `none` for a complete known zero; `applied` for a complete positive actual discount. |
| `comparison` | `match`/`mismatch` only for a settled, complete payment tied to the original Checkout session and a recorded expectation. Renewals/incomplete payments are `not_comparable`; absent expectations are `unrecorded`. |
| `completeness` | Order: `unrecorded`, `complete` or `review`. Each payment: `complete` or `review`. A mismatch requires order review while preserving actual recorded values. |

Expected subtotal after discount excludes tax; it is never labeled cash paid. Initial comparison checks currency, gross, discount and Coupon/PromotionCode identity. It does not mistake taxes or credits for a discount. A renewal without the original session association cannot be compared against a once-only initial offer. A fully discounted free payment retains actual zero cash and its applied discount.

Exact provider/account/mode, purchase ID and workspace/resource target association is required. Native facts with multiple lines, the wrong product/price/quantity, or an ambiguous product revision suppress invoice-level monetary values and discount identities rather than allocating totals by guesswork. Legacy subscription facts have `purchaseId=null`; the projection never associates them by customer, subscription, workspace or current product alone.

The output intentionally omits raw event IDs, actor/buyer/customer IDs, request keys, charge/intent arrays, lines, refunds and internal review strings. It retains only canonical payment identity, safe fixed discount identities, timestamps, actual amounts and derived statuses for the authorized purchaser.

## Persistence and bounds

One D1 query matches authorized purchase/workspace/provider/account/mode tuples against `commercePaymentSnapshotTable`. A single JSON parameter represents the up-to-100 scopes, avoiding an excessive number of D1 bound parameters. The selector additionally checks the payload's exact resource target and native provenance before exposing facts.

The query reads at most 5001 rows and projects at most 5000. The extra row detects incomplete coverage; if capped, every result in that batch is marked for review, including purchases with no returned snapshots. A truncated read never claims that a discount or payment did not exist. The authoritative payment merger receives `complete=false` for this case.

The current schema stores `purchaseId` inside the immutable JSON snapshot and has no purchase-ID index. Output and request size are bounded; the query can still scan historical rows to find associations. An indexed association is a future core/facts-owned performance improvement, not an alteration made by this task. No schema, facts writer or migration was changed.

## Evidence

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/billing/commerce/orders/selector.test.ts
```

The focused selector/fake-store suite currently has **15 passing tests**. It covers missing history versus actual zero, exact expected/actual fields, mismatches, renewal separation, replay/refund/dispute merges, conflicting settled discount components, source/scope/target isolation, allocation refusal, truncated batches, malformed expectations, free checkout, safe output and one store read for 100 purchases. The facts owner extended the authoritative merger's conflict check; this projection calls that same rule.

The final verification invocation also ran 29 resource lifecycle/context/installed-SDK fake-HTTP tests: **44 tests passed in 3 files**. No global checks, D1 integration, browser journeys, provider requests/writes, migrations or commits ran. Shared schema/query execution, API serialization and full customer rendering remain with the integration coordinator and their respective owners.
