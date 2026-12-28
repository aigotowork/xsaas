# Stripe discount resources

> [文档地图](../../README.md) · [领域入口](README.md)

This service prepares and manages Stripe Coupons and PromotionCodes inside the application. Operators can create, import, inspect, verify, disable and recover resources through the same native service used by the admin facade. Stripe Dashboard object creation is not a prerequisite.

The service declarations are [contracts.ts](../../../packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts); shared resource values belong to [model.ts](../../../packages/saas-server/src/modules/promotion/discounts/resources/model.ts). [service.ts](../../../packages/saas-server/src/modules/promotion/discounts/resources/service.ts) owns lifecycle decisions; [policy.ts](../../../packages/saas-server/src/modules/promotion/discounts/resources/policy.ts) owns canonical rules and verification. The unique [Repo contract](../../../packages/saas-server/src/modules/promotion/repository/discounts/resources/contracts.ts) and [client](../../../packages/saas-server/src/modules/promotion/repository/discounts/resources/client.ts) own D1 persistence; [stripe.ts](../../../packages/saas-server/src/modules/promotion/discounts/resources/stripe.ts) implements the Stripe port.

## Callers and configuration

Staff callers authenticate and authorize before calling the service. The resource service is a trusted server boundary, not an independently authorized public endpoint. The admin facade owns request schemas, translated feedback and API/MCP contracts. Checkout owns campaign/rule selection, customer eligibility, session admission and existing commitments.

```ts
const { createApplicationDiscountResourcesService } = await import(
  "@xsaas/saas-server/composition/promotion/discounts.ts"
);
const resources = await createApplicationDiscountResourcesService();
const result = await resources.create({
  scope: { provider: "stripe", accountId: verifiedAccountId, mode: "test" },
  revisionId: fixedRuleRevisionId,
  requestKey: durableRequestKey,
  terms: {
    kind: "coupon",
    discount: { kind: "percent", basisPoints: 2500 },
    duration: { kind: "once" },
    productIds: [verifiedStripeProductId],
    maxRedemptions: 100,
    redeemBy: fixedRedemptionDeadline,
  },
});
```

Application composition uses the existing lazy `getStripe()` client and `D1_DB`. No new credential, binding, namespace or SDK upgrade is introduced. The adapter reads the authenticated account and balance to derive account/mode; input scope must match. Credentials need account/balance reads, Coupon read/write/delete and PromotionCode read/write permissions. Existing setup/config owns credential provisioning. Installed SDK validation used Stripe **22.6.2**, with the existing pinned API **2026-08-26.dahlia**.

Historical reads remain available without Stripe configuration:

```ts
const { createD1DiscountResourcesRepo } = await import(
  "@xsaas/saas-server/modules/promotion/repository/index.ts"
);
const repo = createD1DiscountResourcesRepo({
  database: env.D1_DB.withSession("first-primary"),
});
const record = await repo.get({ operationId });
const page = await repo.list({ scope, status: "unknown", page: { limit: 25 } });
```

The Repo requires an injected `D1DatabaseSession`; application factories select the session or retain a borrowed session. Shared representation ceilings live in `resources/limits.ts` as `DISCOUNT_RESOURCE_LIMITS`, reused by native validation and admin schemas.

## Native creation context

`readApplicationDiscountResourcesContext({database?,stripe?,couponCursor?,couponLimit?}={})` from `packages/saas-server/src/composition/promotion/discounts.ts` supplies the authenticated account/mode and form options. Staff authorization precedes this call. Scope is derived once through the existing provider factory; the form displays it readonly. Campaign/rule/revision comes from the owning campaign entry and uses Checkout's canonical revision helper.

The return value is `DiscountResourcesContext`: `scope`, `products`, `productsComplete`, paginated `coupons`, and typed `warnings`. Each Coupon option contains local operation ID, bound provider ID, fixed revision, a numeric discount label and structured terms. D1 filters account/mode, Coupon kind, ready state and enabled intent **before** pagination; default 25, maximum 100, operation cursor carried by `coupons.nextCursor`. These are local verified options; a mutation still rechecks current remote rules/availability.

Product options retain the exact Catalog reference/revision/name, provider Product ID, price ID, currency, integer amount and interval. Native options reuse matching verified `paymentBindings` and Catalog readiness. An empty native binding list does not hide configured legacy subscriptions: unique nonempty configured price IDs are read from Stripe, their actual interval/product/mode/amount is verified, and `resolveLegacyCheckoutProduct` supplies the existing immutable mapping. Unknown/rotated, mismatched or unavailable prices are omitted with warning codes. No provider Product ID is fabricated and no object is created by context loading.

Product output and configured price reads are each capped at 100; remote reads use batches of five. A cap sets `productsComplete=false` plus `product_limit`. Other warnings are `product_unmapped`, `product_unavailable` and `product_mismatch`, translated by the surface. One provider Product may appear in multiple exact Catalog/price/interval options; a Coupon's applies-to selector can deduplicate those choices by provider Product ID. Numeric Coupon labels are fallbacks; surfaces can format structured amounts in the viewer's locale.

`get`/`list` return persisted facts, including last verification time. They do not promise current remote readiness. Pages use an opaque operation-ID cursor, default 25 and maximum 100 rows. Provider mutations use lazy runtime composition; local campaign/reward reads need not instantiate it.

## Lifecycle and operations

| Operation | Behavior |
| --- | --- |
| `prepare(input)` | Canonicalize and persist fixed rules, scope, revision, request identity and provider key; no provider mutation. A code also verifies its existing local Coupon reference. |
| `create(input)` | Prepare, reconcile existing objects, create when safe, then verify exact rules before readiness. Replaying the request returns the original operation. |
| `import({...input, providerObjectId})` | Persist expected rules and identity, retrieve that object, then verify. Missing/incompatible objects remain visible for attention; import never creates or rewrites them. |
| `get({operationId})`, `list(filters)` | Read durable records through D1, including unknown and disabled history. |
| `sync({operationId})` | Read remote state and compare fixed rules. It does not create or disable remote objects. |
| `disable({operationId})` | Persist disabled intent before remote mutation; delete a Coupon or set PromotionCode `active=false`. |
| `recover({operationId})` | Reconcile the original operation. Complete a pending disable, or safely retry the same creation key within its retention window. |

Command results contain either `{ok:true,value:record}` or `{ok:false,error:{code}}`. An accepted operation can return `unknown` or `needs_attention`; `ok:true` does not mean a remote resource is ready. `busy` means another lease owns the attempt, and callers retain the same operation/request key. The admin surface should display `status`, `desiredState`, `lastError` and `verifiedAt` together.

| State | Meaning and next action |
| --- | --- |
| `prepared` | Fixed command exists; `recover`/`create` can perform its first provider mutation. |
| `writing` | A conditional, two-minute lease owns provider work; do not start a new operation. |
| `unknown` | The write may have happened, or remote evidence is incomplete. Recover the same operation. |
| `ready` | Exact scope, rules, creation ownership, availability, time and cap were verified. New checkout admission must synchronize again. |
| `disabled` | New use is unavailable, due to remote status, expiry, exhaustion or confirmed disabled intent. History remains. |
| `needs_attention` | Rules/ownership drift, duplicates, missing import/object, provider rejection or unsafe retry age requires reconciliation. Never grant new use. |

`desiredState=disabled` always prevents new admission, including when a provider response is unknown or a create is still in flight. An in-flight create cannot overwrite a newer disable intent: D1 updates compare the persisted version. Recovery after its lease expires finds and disables the original object. A failed database receipt can leave `writing` until that lease expires; it does not authorize a replacement operation.

## Coupon and code rules

Coupons contain integer basis-point discounts (`1..10000`) or positive integer minor-unit amounts in one currency; `once`, `forever`, or positive integer repeating months; up to 100 Stripe product IDs; optional total redemption cap; and optional redemption deadline. Empty product scope means unrestricted products. Repeating months describe Stripe's discount duration, not a campaign window or a count of paid invoices.

PromotionCodes reference a fixed local Coupon operation and separately contain the public code, customer restriction, expiry, code cap, first-transaction restriction and optional minimum amount/currency. Codes canonicalize case; product sets canonicalize ordering. A restricted parent requires an explicit code deadline/cap no broader than that parent. The parent Coupon is re-read and verified before code creation and before code readiness. A code never becomes a direct Coupon checkout shortcut: pass its actual `promotion_code` ID to Stripe so its restrictions remain enforced.

Parent identity and parent availability are separate checks. An exact parent that is inactive, exhausted, expired or locally marked for disable makes an enabled child `disabled/resource_disabled`; this is not immutable-rule drift. An unused child can therefore be unavailable when the parent has exhausted its cap. Each object's `timesRedeemed` belongs to that object: child cap1 and parent cap2 are independent populations, not one shared counter.

An original owned child can still be disabled and recovered when its exact parent is unavailable. Missing parent proof, wrong account/mode/identity/ownership or changed rules remains `needs_attention/rules_mismatch` and permits no child mutation. A prepared child with no remote object still requires a usable parent before its first create; an unavailable parent yields `coupon_not_ready` without setting firstAttemptAt or sending a provider create. Replaying create/recover retains the original operation, provider key, code, Coupon relationship and any existing provider object; availability never authorizes a replacement resource.

All service timestamps are integer milliseconds; provider deadlines must be divisible by 1000 for lossless Stripe conversion. Money, caps, months and basis points use safe integers. Changing an immutable rule requires a new request, fixed revision and resource. A request key reused with different rules, revision or import target returns `request_conflict`.

Newly created objects must carry the matching operation/revision metadata. Imports may retain foreign metadata, but still require exact supported rules, matching account/mode and the expected Coupon identity. Unknown future rule types, customer-account restrictions and alternative currency options fail closed. Unsupported imports are not silently narrowed into a different offer.

Disabling prevents future redemption; it does not revoke Discounts already attached to subscriptions, cancel already created Checkout sessions, or erase purchase facts. Campaign end, new-admission cutoff, payment grace and applied-discount duration remain separate policies owned by Checkout/campaigns. Zero-price results are valid discounts; cash reward qualification belongs to the trusted payment service.

## Durable recovery and schema

Core owns `promotionDiscountResourceTable` in [promotion-schema.ts](../../../packages/saas-server/src/modules/promotion/storage/promotion-schema.ts), with typed specification and provider snapshots from the native contract. Each row is both resource identity and durable operation receipt: fixed account/mode/revision/specification, original create key, provider object ID, desired state/status, lease, version, first-attempt time and verification history. Uniqueness covers account/mode/request key and account/mode/kind/provider object. The resource worker made no schema or migration edits.

Before a provider write, D1 contains the operation/key and first-attempt timestamp. Coupon IDs are deterministic (`promotion_<operationId>`). PromotionCode recovery lists by its fixed code, includes inactive objects, and matches operation metadata. It reads at most ten pages of 100 rows; incomplete coverage or duplicates never proves absence. No new provider key is generated for recovery.

After an uncertain write, complete reconciliation must precede a retry. Creation retries stop at **23 hours after the original first attempt**, conservatively inside Stripe's minimum 24-hour idempotency retention. After that point recovery may still find and link the original object, but absent evidence stays `needs_attention`; even an unchanged key must not create again after provider retention expires. An operator cannot use recovery to revise the immutable rules.

A disabled intent with an uncertain original create and no object found remains `unknown`: one absent read cannot prove a delayed remote create will never complete. A never-attempted operation can be disabled immediately. Known Coupon deletion and inactive code confirmation can close a disable. Creation/disable keys and expected identities stay stable across every attempt.

## Verification and remaining integration

Focused fake-provider and installed-SDK tests run with:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/discounts/resources/service.test.ts \
  packages/saas-server/src/modules/promotion/discounts/resources/stripe.test.ts
```

The current focused resource result is **29 tests passed**. Cases cover lost successful creation/disable responses, same-key retry, retention expiry including PromotionCodes, late discovery, incomplete/duplicate reconciliation, rule/account/mode/metadata mismatch, import, parent/code constraints, delayed first attempt, local expiry/cap boundaries, concurrent duplicate creation and disable winning over an in-flight create. The actual installed SDK runs against an in-memory HTTP transport to verify request serialization, stable provider IDs/keys, code restrictions, pagination and permission/missing-object distinctions. Context cases cover native bindings, authenticated scope, Coupon filters/cursor, empty-bindings legacy discovery, observed-price validation, unavailable/unmapped prices, product caps and currency precision. The final combined run with the 15 order tests passed **44 tests in 3 files**.

No live Stripe writes or provider acceptance, migration generation/application, D1 integration execution, repository-wide checks or browser journeys were performed. Core owns migration/schema integration; commerce/surfaces own campaign binding, admin presentation and final checkout integration. The shared verification coordinator owns final type/lint/D1/browser acceptance. Fake-provider evidence establishes recovery decisions and SDK request behavior, not successful operation against a real Stripe account.

The later [P4 source increment](../../../.controller/promotion/verification/payments/p4-source.md) adds twelve resource-service and two SDK cases. Its original affected run retained64pass/1staleassertionfail; the corrected unavailable-parent assertion passed separately, followed by three new unavailable-parent no-create guards. No final full68/68 run or remote cap/expiry acceptance is claimed. Exact-file lint/semantic checks passed; original provider operations and cleanup refusal remain pinned.
