# Promotion Core

> [文档地图](../../README.md)

Core owns immutable campaign terms, trusted qualification, request receipts, claim uniqueness and D1 counts/budget admission. [Native declarations](../../../packages/saas-server/src/modules/promotion/contracts.ts) are authoritative. [Campaign operations](campaigns.md) and [redemption codes](codes.md) detail their own commands. This is source implementation documentation; production migration and full user-path acceptance belong to integration.

## Services and boundaries

| Entry | Capability |
| --- | --- |
| `campaigns/index.ts:createPromotionCampaignsService({store, validatePackage, validateCheckout, now})` | Preview a draft using the same schema/Catalog policy as publication; create/edit; immutable publication; activate/pause/end; staff reads; published-only discovery |
| `claims/index.ts:createPromotionClaimsService({store, admissionsEnabled, now, newId})` | `preview`, `claim`, trusted `claimFromFact`, actor-scoped `getMine`/`listMine`, `getLatestForRule` |
| `codes/index.ts:createPromotionCodesService({store, claims, now, newId})` | Bounded code batches, code/batch reads and disable, preview/redeem through core admission |
| `packages/saas-server/src/composition/promotion/index.ts` | Composes stores, Catalog validation and the typed `ServerConfig.switches.promotionAdmissions` admission reader from `FEATURE_PROMOTION_ADMISSIONS_ENABLED` (default false) |

Actor verification/suspension/personal workspace come from the calling auth/fact adapter, never a request body. Targets are fixed personal beneficiaries. A normal claim requires the actor's personal target; a referral may target another user only when its authoritative enrollment row fixes that exact beneficiary. Core never exposes a user-controlled reward quantity. The internal payment-only `claimFromFact` validates its award against the immutable referral payment rule and persisted enrollment.

UI, REST and MCP call these services. A staff adapter authorizes campaign/code commands before using them. No browser code should import a D1 store. Claim reads require the actor ID even if the caller knows a claim ID; reward beneficiary reads are owned by Rewards.

## Publication and time

A campaign has a mutable `draft`, `draftVersion`, runtime `state`, and optional `activeRevision`. Publication validates bounded rule/schema/Catalog support, then atomically compare-and-swaps the version and inserts a revision only when that update changed one row. Published `terms` are never updated. Publication does not automatically activate a new campaign. `ended` is terminal; pause prevents new activity participation while retaining published history.

`startsAt <= eligibilityAt < endsAt` defines the acquisition window in integer milliseconds. An activity may remain stored as active after its wall-clock end; qualification and published discovery both enforce the time window. Previously committed reward occurrences retain their own starts and expiry windows independently.

Rule kinds are finite: onboarding, referral registration, referral payment, check-in, package redemption and checkout discount. Rule keys survive publication. A released key cannot change kind or its check-in mode/time zone/interval, including after removal and reintroduction. Core evaluates verified/suspended status, fixed personal target, registration interval and fixed product-version conditions. Checkout discount rules use the separate Commerce admission service.

For a new claim, the pure [qualification selector](../../../packages/saas-server/src/modules/promotion/claims/policy.ts) preserves refusal priority: suspended actor, disabled admission, verification, fixed target, duplicate claim, campaign state/window, registration/product conditions, rolling predecessor/interval, count limits, then budget. Simultaneous refusals are covered by [policy tests](../../../packages/saas-server/src/modules/promotion/claims/policy.test.ts). Existing request replay still precedes this qualification path.

## Claim, budget and identities

```text
trusted source + fixed revision/rule/target
  -> pure qualification + complete bounded occurrence plan
  -> one D1 batch:
       INSERT claim SELECT ... WHERE current state + counts + budget + code/rolling guards
       INSERT each reward SELECT ... WHERE the new claimId exists
       UPDATE enrollment claimId WHERE that same claim exists
  -> immutable receipt, then Rewards performs Billing effects
```

All count/budget authority is D1. The shared `queries/usage.ts:promotionUsageQuery` counts package claims plus checkout admissions with a non-null discount snapshot; no-offer checkout receipts occupy no slot and discounts contribute zero reward budget. Both preview paths and both conditional admission writes call this query, including mixed campaigns. `promotion_claim.budgetUnits` reserves the sum of every planned occurrence immediately. Pending, blocked and canceled rewards continue occupying this budget; neither retry nor refund opens new slots. No independent counter or second balance can drift from the admitted facts. Maximum planned occurrences is the shared `MAX_PROMOTION_OCCURRENCES` (120).

| Identity / cap | Exact scope |
| --- | --- |
| Request replay | `actorUserId + requestKey`; target/source/code/period/enrollment/product and payment award parameters must match |
| Calendar check-in | Campaign + stable rule + actor + beneficiary + server-derived period; source/request churn and revision changes cannot reopen it |
| Onboarding | Campaign + stable rule + actor + beneficiary; once across revisions |
| Other source claim | Campaign + stable rule + actor + beneficiary + canonical source kind/ID |
| Campaign claim cap | Package claims + adopted-discount admissions in a campaign |
| User claim cap | Campaign + actor across both claim and adopted-discount stores, rules and revisions |
| User period cap | Campaign + actor + periodKey across both stores; checkout uses the fixed `PROMOTION_CHECKOUT_PERIOD_KEY` (`checkout`), never a purchase/request ID |
| Budget | Sum of all admitted claim budget units in the campaign |
| Code / user code cap | All accepted claims with codeId / codeId + actor |
| Batch cap | All accepted claims across every member code |
| Reward occurrence | claimId + occurrence, with stable rewardId retained forever |

Independent quotas need separate campaigns. A new revision is not a new eligibility scope. Request replay compares meaningful parameter tuples rather than property-order-sensitive caller objects. Transient auth flags and recovery time do not alter an existing receipt. The exact original request replays before admission flags/state/window checks. A changed parameter returns `request_conflict`.

The first conditional INSERT repeats count/budget checks inside the D1 write. A zero-row INSERT is an ordinary refusal and cannot produce rewards or an enrollment link. A concurrent loser reloads the original receipt or re-evaluates the refusal. Rolling check-in additionally compares the latest persisted predecessor and minimum interval in that same conditional write. The latest read and business identity both exclude campaign revision.

## Enrollment and recovery

Engagement creates the registration fact atomically with the new account and snapshots published offers at first verification. It owns `offersJson`; existing accounts cannot manufacture a new registration. `promotion_enrollment` fixes user, target, source, campaign revision and first-verification `startsAt`. The core loads the enrollment by ID, verifies actor/rule/target, and uses its fixed version and anchor. The first-verification offer snapshot is gated by the admission switch: disabled admission fixes an empty offer list and enabling later cannot reinterpret that verification. An authoritative enrollment preserves that accepted acquisition eligibility through later pause/end/disable. Counts and budget still pass atomically when its first claim is persisted; a budget refusal does not manufacture an unlimited asset promise. A successful non-payment claim links the enrollment in the same batch.

An enrolled referral payment has a separate persisted `paymentsUntil = startsAt + paymentWindowSeconds * 1000`. This exclusive payment deadline is independent of the campaign acquisition end. Its trusted canonical payment may earn after the activity is paused/ended, provided it falls inside that enrollment deadline and the frozen payment policy qualifies it. The original paidAt is `sourceOccurredAt`; waiting time is part of the validated award terms. Payment admission also requires `factAuthorization` naming the durable referral-payment receipt and its current version. That exact version, eligible/waiting decision, source, target, fixed revision and award terms are repeated inside the conditional claim INSERT, so a concurrent review/refund prevents stale dispatch. Authorization is excluded from the immutable request tuple: an already committed claim still replays after the decision version changes. A new partial-refund award starts `blocked` with `source_hold_pending` before it becomes visible to a worker; a fully refunded unseen payment creates no new gross source. `claimFromFact` never uses recovery time as the grant anchor or truncates the promise at campaign end. A payment enrollment can produce several payment claims, so its single `claimId` is not overwritten; referral-payment receipts own those links.

A claim persists every finite occurrence before any Billing call. Rewards scans the persisted rows and replays stable reward sources into Billing; it does not create new timing on retry. Catalog owns credit bucket expiry. `expiresAt` in the reward is a fixed optional grant window. A delayed occurrence must retain its original anchor and expiry, so an expired promise cannot become a fresh credit grant.

Switching off new admission does not hide receipts/history, stop pending reward scans, or prevent fulfillment recovery. No Stripe configuration is required for local gift/redemption capability. Checkout readiness remains in Commerce.

## Persistence map

All new tables are declared in [promotion-schema.ts](../../../packages/saas-server/src/modules/promotion/storage/promotion-schema.ts). Runtime IDs have application defaults; no database defaults or manually authored migration were added.

| Facts | Owning writer / purpose |
| --- | --- |
| campaign / campaign_revision | Core Campaigns; mutable control and immutable terms |
| claim / reward | Core admission; quota/budget evidence and complete recoverable occurrences; Rewards updates fulfillment status/IDs |
| code_batch / code | Core Codes; package redemption authority, aggregate and per-code caps |
| registration / referral_code / enrollment | Engagement; account attribution, first-verification offers, fixed participation |
| discount_resource / checkout_admission | Commerce; durable Stripe operation intent and exact checkout context, including no-discount admissions |
| commerce_payment_snapshot / commerce_payment_history | Commerce; immutable trusted amounts and resumable completeness fence |
| referral_payment / referral_payment_scope / referral_payment_recovery | Commerce; canonical payment decision/reversal receipt, unique provider scope per enrollment and fair buyer recovery cursor |

Reward rows retain `fulfillmentIds`, attempt count, retry time, error and canceledAt alongside immutable package/source/target/timing. A canceled fact is preserved. Remote operations retain exact provider keys, desired state, first attempt and reconciliation evidence; Core merely owns the shared schema, not those provider workflows.

## Evidence and integration

Focused claim policy units passed 16 tests. Twenty-two production claim SQL tests also passed against SQLite with metadata-derived table declarations; this caught and corrected a table/index name collision before migration. These local tests establish SQL predicate/receipt behavior, not Cloudflare D1 session behavior.

[Real D1 acceptance source](../../../tests/integration/promotion-core.test.ts) covers last-slot and budget races, same-request races/parameter conflict, campaign/user/period limits, revision-independent claims, rolling predecessor races and complete finite promise replay after disabling admission. It also exercises real campaign publication races, pointer rollback on revision insertion failure, immutable old terms and published-only discovery. It is intentionally unrun in this domain: integration owns the coordinated heavy-check window, schema root registration and the single generated migration. Campaign and Codes child tasks retain their focused unit evidence (39 and 9 passing tests respectively; 86 across Core). No deployment, migration generation/application, global lint/typecheck/unit/build/integration/E2E/fallow was run here.
