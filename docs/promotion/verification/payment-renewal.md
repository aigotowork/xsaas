# Native subscription renewal source contract

> [文档地图](../../README.md) · [领域入口](README.md)

Owner: promo-commerce-nonovi, parent zulupe; attachment followup: bizeno ([Task](../../../.controller/promotion/verification/payments/clock-attachment.md)); [source Task](../../../.controller/promotion/verification/payments/p2-source.md). P1 is separately frozen. [Main acceptance](../../../.controller/promotion/verification/integration.md) owns actual runs; this is source design, with no provider execution.

## Pinned binding and original purchase

Use linked Stripe22.6.2, API2026-08-26.dahlia and CLI1.55.3. Both root and candidate resolve the same22.6.2 package. Its TestClockCreateParams.customer and the versioned [create operation](https://docs.stripe.com/api/test_clocks/create?api-version=2026-08-26.dahlia) permit attachment to an existing Customer. The versioned [advanced usage](https://docs.stripe.com/billing/testing/test-clocks/api-advanced-usage?api-version=2026-08-26.dahlia) requires a non-past initial frozen_time, forbids attachment when account Automations are configured, and states that deleting the clock also deletes its Customer and subscriptions. Account-specific eligibility is not yet executed; refusal stops the fixture and never disables account settings or creates another Sandbox.

Parent46654 prefers attachment after the original native first invoice is paid, conditional on that pinned capability. This explicitly replaces the earlier before-admission setup order. A fresh referred actor completes the existing native subscription Checkout with its original Customer, Session, purchase, Price and first invoice. Genuine enrollment is fixed before payment under a declared subscription product/window, N=2 and explicit stacking. No app mapping is rewritten. After independent proof of first payment, attach a new clock to that exact Customer and verify both Customer.test_clock and Subscription.test_clock before advancing. The original Session/first-invoice receipt remains unchanged.

This finite P2 fixture requires a monthly Price and freezes paymentWindowSeconds=90*86400, waitingSeconds=120 and firstPayments=2 before real buyer verification. Its payment cutoff is the original enrollment.startsAt+90days; assert actual renewal paidAt < paymentsUntil, including observed finalization delay. The campaign publication/activity window remains separate from the frozen enrollment deadline. P1's one-hour window and one_time-only guard are not inherited, and no domain limit is changed. Annual renewal requires a separately declared longer fixture and is unexecuted.

## Callable provider contracts

The new subscription-renewal/provider.ts module is a library of the existing Sandbox runner, with no executable entrypoint. Its Stripe client comes from the existing pinned createStripeSandboxClient. Every mutation consumes an exclusive private immutable command prepared before dispatch.

| Operation | Input and result | Required behavior |
| --- | --- | --- |
| prepareSandboxSubscriptionClock | {stripe, scope, commandPath, frozenTimeSeconds} → stored command | scope pins run/account/test/API, fresh buyer/workspace, original purchase/Session/Customer/subscription/item/first-invoice/Price. Authenticated account+test balance, exact original paid lineage and complete customer subscription/schedule/quote ownership reads precede preparation. Initial frozen time is future relative to wall/provider evidence and before the first observed renewal boundary. Persist fixed name/key/parameters before mutation. |
| attachSandboxSubscriptionClock | {stripe, commandPath} → {command,clock,state,recovered} | Reconcile Customer.test_clock first. Matching name and original Customer+subscription membership must hold. Ready requires the exact saved frozen time; advancing with the exact saved target returns state=pending. Pending never authorizes renewal. Retry creation only when neither original mapping is bound, using the unchanged command/key inside23h while the fixed initial time remains valid. Unknown outcome preserves the command. Wrong owner/name/target/status, incomplete lists and Automations refusal still stop. |
| observeSandboxClockAttachment | {stripe, commandPath, clockId} → {command,clock,state,recovered:true} | Read-only observation of the accepted clock ID with fresh authenticated original account/test/Customer/subscription checks. Require the same returned clock ID, membership, name and saved target. Missing or changed membership never dispatches create or advance. Recover pending or ready after23h without extending permission to dispatch. |
| prepareSandboxRenewalAdvance | {stripe, attachment, commandPath} → stored command | Pin the observed original subscription item's current_period_end as the first target. Never calculate month/year by adding a fixed duration or use latest invoice as an original anchor. Require state=ready and freshly re-read the same clock as ready at the original attach target, sole owned subscription/item and no earlier unseen renewal. |
| advanceSandboxRenewalClock | {stripe, commandPath} → advancing/ready observation | Reconcile ready/advancing target before dispatch. Same clock/key/target after unknown response; no second period advance to obtain a convenient invoice. Clock ready does not establish paid invoice or local delivery. If auto-finalization leaves the invoice draft, a separately recorded same-clock advance to the provider's observed finalization deadline may be proposed; never finalize/pay a synthetic replacement to pass P2. |
| readSandboxSubscriptionRenewal | {stripe,scope,advance} → raw provider evidence | List invoices with explicit original subscription/customer filters and complete bounded pagination; unfiltered lists omit clock-generated invoices. Read each original invoice's complete lines and InvoicePayments, PaymentIntent/Charge and actual evt IDs. Preserve raw firstEvents and renewal events separately, plus wallObservedAtSeconds after collection; no synthetic first-event metadata is used. Do not reconstruct money or claim a renewal from clock.ready alone. |

Attachment transitions are owned by `selectSandboxClockAttachment` in `evidence.ts`; `provider.ts` owns authenticated reads/dispatch, `integration/renewal.ts` owns phase order, and the existing browser helper owns the bounded wait and private observations. The attach command remains immutable with clockId=null; accepted observations carry the clock ID separately.

| Observation / trigger | Attachment state and allowed next action |
| --- | --- |
| Create or original membership recovery returns advancing, same saved target, frozen time no later than target | pending; read only this clock until ready. Repeated reads/recovery cannot prepare a boundary or dispatch an advance. |
| Same accepted clock becomes ready at the exact original target, or is already ready on recovery | ready; fresh original subscription coverage supplies its original invoice boundary. |
| Accepted attachment reply is lost | Keep the original command; recover through original Customer/subscription membership with the same name/target. No replacement key, time or identity. |
| Existing 180-second wait is exhausted | Unresolved; keep the original command and any pending observation, with no boundary command. A later explicitly owned same-run resume observes the original association. |
| Account/test, owner, accepted clock ID, name, target or status disagrees | Refuse; no create/advance fallback. |

The browser records `p2-clock-attachment.pending.json` and `p2-clock-attachment.ready.json` separately when observed. A pending observation is retained before waiting. The existing `POLL_TIMEOUT=scaleE2ETimeout(180_000)` policy is unchanged; attachment observation never calls the advance operation to force readiness. An original attach already ready needs no extra polling.

Each mutation key is fixed by run+original purchase+phase. Scope and saved payload are immutable. Ambiguous/truncated/stalled pagination fails closed. A proved original result may be recovered after the23h retry horizon; an absent result does not authorize another create after it. Provider creation time, clock seconds and Worker UTC milliseconds remain separate fields.

## Invoice and native evidence

The source asserts provider ownership with assertSandboxSubscriptionOrigin/assertSandboxRenewalProvider and raw native checkpoints with assertSandboxNativeRenewal({scope,provider,evidence,prior}). Together they require:

- The first and renewal invoices are distinct, paid and same account/test/Customer/original subscription/item/Price/quantity/currency. First billing_reason is subscription_create, renewal is subscription_cycle; no trial, proration, tax, shipping, customer balance credit, foreign or extra line in this finite fixture. First and renewal cash receipts, PaymentIntents and Charges are distinct and each belongs to its own invoice. Every list is complete.
- Renewal coverage starts at the first line's original coverage end and advances it. Original anniversary/anchor and original native purchase remain fixed. Expected first-Coupon discount is not copied to renewal. Each invoice's actual discount/cash is independently derived through native normalizeInvoicePayment and readInvoiceCash; the once Coupon is exhausted after the first invoice.
- The retrieved original invoice.paid event points to the renewal invoice and preserves its actual API version/account/test/object/time. Its stored api_version may differ from the request pin and its wall event.created may precede the clock-future invoice.created. Exact event ID listener forwarding, signed handler result and read-after-delivery native records are separate evidence. Locally signing a retrieved original event remains locally_signed_original_event_replay.
- Native commerce_payment_snapshot canonical identity uses the renewal invoice and may have checkoutSessionId=null. The original Session remains the purchase anchor. billing_payment_fact may retain the purchase's original Session for native coverage routing; do not force the monetary snapshot to copy it. Native fact coverageKey is [invoiceId,lineId]; original event/object/status/processed marker and all source/effect/grant/bucket/ledger joins are retained.
- Paid coverage produces its declared effects according to native selectPaymentGrants. The existing catalog fixture clones credits-500-entitlements, whose credit schedule is payment_once: its effect key is purchase-wide, so renewal must retain the original single purchased-credit grant, not mint another500credits. A recurring package would require an explicit different fixture contract. One canonical paid invoice occupies one rebate ordinal under the same frozen N=2 enrollment: original invoice duplicate stays ordinal1; renewal is ordinal2 and may issue its distinct Promotion reward. Neither duplicate delivery nor repeated recovery adds another original source/grant, ledger delta or ordinal. P3's failed/recovered next invoice and N+1 exclusion remain separate work.

## Invoice read completeness

The verification provider uses the same read contract as native `commerce/facts/stripe-reader.ts` and `history.ts`. The filtered, completely paginated invoice population establishes which original invoice to read; it is not the monetary object. Retrieve the first invoice and selected renewal/third invoice by exact ID with `expand: ["discounts"]`. Read complete line pages with `expand: ["data.discounts", "data.discount_amounts.discount"]`, including each cursor request. Keep native `PROVIDER_PAGE_SIZE=100` and `readProviderPages`' ten-page/stalled-cursor refusal. Settlement ownership reads retain the same line expansion contract.

```mermaid
flowchart TD
  A[Authenticated account/test and original Customer/subscription] --> B[Filtered complete invoice population]
  B --> C[Select exact original renewal or third invoice ID]
  A --> D[Retrieve first invoice with expanded discounts]
  C --> E[Retrieve selected invoice with expanded discounts]
  D --> F[Complete line pages with expanded Discount references]
  E --> F
  D --> G[Native readInvoiceCash: InvoicePayment to PI/Charge and refunds]
  E --> G
  F --> H[Unchanged native normalizeInvoicePayment]
  G --> H
  I[Unchanged raw original events and wall observation] --> H
  H --> J[Provider completeness, identity, coverage and money proof]
  J --> K[Compare native amounts and actual Discount/Coupon/PromotionCode graph]
  K --> L[Original N=2 history, adopted stacking consent, once grant and ledger joins]
  L --> M[P3 retains accepted P2 baseline through failure, same-invoice recovery and replay]
```

The native normalizer already rejects a string-only Discount whose Coupon is unknown. An incomplete verification read is insufficient proof of the payment; it does not establish that the payment itself is invalid. Request the required provider identity rather than removing `discount_identity_incomplete`, review/completeness checks, or reconstructing Coupon/PromotionCode from metadata. Raw event bodies remain unchanged and may contain string Discount references; the authenticated current monetary GET supplies expansion. Native stacking consent comes from the adopted checkout admission snapshot, never from expansion alone. Native/provider reconciliation also compares each actual Discount ID, Coupon ID, PromotionCode ID and amount, independently of equal invoice totals.

The explicit discounted-first fixture represents gross500/discount63/cash437 followed by an undiscounted renewal500, alongside the unchanged default undiscounted cases. Its fake external HTTP replies expand identity only when the real pinned SDK serializes the corresponding query. Omitted invoice expansion and an omitted line expansion for a line-only discount therefore exercise the native normalizer's existing refusal. The same baseline is carried through P3 decline/action→paid and late replay; original first/second cash, N=2, purchased once grant, sources, buckets and ledger remain fixed.

Native history scans persist their own `history:<scanId>:<invoiceId>` observations. The current merged paid projection may therefore carry a history observation ID. Original delivery proof joins the signed original event to its own complete native paid snapshot and processed coverage fact; it does not require the latest projection to retain that event ID. Both snapshots use the same native invoice scope predicate. Missing, incomplete, nonpaid or foreign original snapshots still refuse even when the current history projection is complete. Projection selection never replaces original listener evidence or creates another financial source.

## Original event version and time domains

`assertSandboxInvoiceEvent` in `subscription-renewal/evidence.ts` owns the shared P2/P3 raw invoice-event proof. `assertSandboxRecoveryEvents` in `invoice-recovery/evidence.ts` selects the required failure/action/paid type for both provider and native recovery. Replay uses the same shared proof after re-fetching each original event. These verification rules reuse native `providerId`, `normalizeInvoicePayment` and canonical invoice identity; no production intake or monetary normalizer changes are included.

| Value | Meaning and proof obligation |
| --- | --- |
| Client/scope API2026-08-26.dahlia | Fixed SDK22.6.2 request/read contract; still required by authenticated provider/replay calls. |
| Original event.api_version | Provider event/destination snapshot version, retained verbatim, including null when supplied. Compatibility follows the required raw object fields and exact graph, not equality with the client pin. |
| runStartedAtSeconds ≤ event.created ≤ wallObservedAtSeconds | Same-domain wall-time bound for the original event and its captured read. Delayed/duplicate delivery does not rewrite this original creation time. |
| invoice.created, paid_at, coverage and clock.frozen_time | Provider-time values. Paid time must be no earlier than invoice creation/coverage start, before coverage end and no later than the proved current clock. Event wall creation is never ordered against these values. |
| Normalized eventCreatedAt / observedAt | Actual event wall milliseconds / captured wall read milliseconds. The signed native service time is separately derived from the proved clock and remains explicitly labeled. |

The raw event must retain evt identity, expected invoice event type, test/account scope, exact invoice/Customer/subscription, currency and matching invoice creation/terms. Modern `parent.subscription_details.subscription` and legacy top-level `subscription` accept the existing string/expanded-ID forms. If both links exist, both must agree; missing or conflicting ownership fails. Authenticated current invoice reads retain the modern pinned graph. A paid event must itself be paid, with matching paid amount and provider paid_at. A raw failure/action event must itself be open with zero paid amount and null paid_at, even when a late replay reads the same invoice already paid. No raw version, timestamp or invoice body is repaired to pass.

P3 local replays additionally authenticate account/test and request pin, require re-fetched immutable event content equality with the retained original observation, then sign the entire retrieved body unchanged. Only `pending_webhooks` is delivery progress: the SDK defines it as the number of webhooks awaiting successful delivery, so endpoint acknowledgements may reduce it between reads. Both retained and retrieved counts must remain nonnegative safe integers. Event identity/type/account/mode/API version/creation time/request and complete `data` remain strictly equal; no other field is excluded. The original listener receipt remains separately required. A replay cannot convert a failure into success, rotate identity, create a paid ordinal or bypass the settled-first native projection.

## Exact trusted-time seam

Stripe advancement changes provider time only. Webhook intake runs through the original signed production route at actual Worker wall time. It can durably accept future coverage while its effects remain scheduled. /__scheduled uses current wall time and has no supported arbitrary-time argument.

The source fixture call is settleNativeSandboxRenewal({input,database,stripe}), where input pins the original scope, signed persisted advance command, renewalInvoiceId, frozen enrollment/campaign/revision/rule and referrer user/workspace. It belongs only to an explicitly generated, run-scoped local Worker fixture overlay of the existing runner; it is not a production API/MCP/server action and is not yet connected. The trusted implementation must:

1. Re-read authenticated account/test, ready clock and original Customer/subscription membership. Prove scope from the native personal actor/workspace, original purchase/binding and processed renewal fact; reject supplied free-form now or arbitrary service names.
2. Derive now=clock.frozen_time*1000, validate it against the saved advancement command and paid renewal coverage, and preserve the raw provider evidence.
3. Call existing recoverPaidPurchases({target:{workspaceId:buyerWorkspaceId},runtime:{database,now}}), then ensureDueGrants with that same owned target/runtime. No global future-time recovery.
4. Call existing reconcileBuyerReferralPayments({buyerId,database,now}) with bounded native history pagination; prove history complete-through covers the renewal. Load the scoped frozen enrollment's durable reward IDs, then createPromotionRewardsService({database,now:()=>now}).fulfill({rewardId}) for those exact originals. Global recoverReferralPayments/rewards.recover would also move unrelated actors into the future and must not be used here.
5. Retain a clearly labeled provider_clock_native_service checkpoint and a second unchanged recovery checkpoint. It proves the actual services at verified provider time, not wall-clock scheduler acceptance. No SQL writes of financial facts, direct claim/grant fabrication or Date.now replacement.

The source now includes the native service composition and a generated-only signed local dispatcher. Its focused tests cover provider command ownership, independent invoice money, route/signature refusal and synthetic native financial conservation; they do not execute D1 or prove actual service composition. The wrapper has not been generated, installed or connected to a preview. Parent must review the separate isolated build/cleanup composition and monthly90day referred-enrollment setup before activation. The current P1 setup is one_time/hour and cannot supply that enrollment unchanged. Browser resume must reuse original persisted commands and account for a clock already advanced beyond attachment; the unactivated helper is not accepted recovery automation.

## Cleanup contract

Keep the listener and original resources alive until renewal evidence has been retained. Existing first-purchase cleanup cancels only the exact original subscription after the journey; P2 must not cancel it between first payment and renewal. Cleanup records are separate from assertions and preserve the first failure.

The default P2 cleanup cancels the verified original subscription, disables original Promotion resources through native services, revokes fixture keys and removes local overlays. Retain the clock/Customer for original evidence; report their IDs and automatic expiry explicitly. Do not delete the clock as a shortcut: it cascades across every attached Customer/subscription. If a later exact-run cleanup command permits deletion, first prove complete same-clock Customer, all-status subscription, schedule, quote and invoice populations belong only to this fresh run, preserve all evidence, and independently read the deletion result. Unknown ownership means no delete. Never clear native mappings or rewrite original financial rows to imitate successful cleanup.


## Source evidence and limits

Static correction evidence: the initial four focused files45/45 passed. After review, affected native11/11 passed with strict original-Session lineage and affected overlay14/14 passed without a server-only mock; these overlap the initial suite. Initial exact nine P2 source/test files plus the browser helper passed type-aware lint and ten owned-file root semantic diagnostics0; final affected three-file lint and two-file Session-lineage semantic checks also passed. The [source Task](../../../.controller/promotion/verification/payments/p2-source.md) records correction artifacts, original diagnostics, candidate basis and the remaining activation gates. Those are source/fake-transport/synthetic-row results only. P0/P1/P2 original-provider and actual native-D1 payment acceptance remain parent-owned and pending.

## Finite integration SOURCE delta

The separately reviewed seam delta now contains the monthly setup, persisted-command orchestration and generated fixture lifecycle; it remains unapplied and unexecuted. The original native provider surface retains `server-only` and its four exports. Its unchanged injected-Stripe pagination/cash implementation lives in `facts/provider/reads.ts`, which the Node verification provider imports. No marker mock or E2E condition override is needed for the complete helper.

Monthly selection requires both referral and renewal opt-ins and an original subscription/month Price. The native campaign publishes N=2, paymentWindowSeconds=90*86400 and waitingSeconds=120 before registering/verifying the buyer. P1 retains its one_time/hour path. Both paths use the original hydrated signup and first hosted Checkout. The monthly path preserves the actual first credited checkpoint, then invokes renewal instead of refunding that first payment. Renewal event IDs use the same original listener receipt verifier; retrieved provider evidence and those receipts are saved before the signed native-time call.

`integration/resumeSandboxRenewal` reads and validates attach/boundary/finalization/maturity files before any provider read or new target selection. A saved attach supplies its original frozen time. With no saved boundary, attach/recover the original association, pass it to the required waitAttachment({commandPath,attachment}) hook, and require the returned ready observation to retain the exact command and accepted clock ID before preparing the boundary. A later command requires its predecessors and the same complete scope/clock/boundary/invoice; only the highest saved advance command is polled, and attachment waiting is skipped once that boundary exists. The existing provider owns dispatch, retry deadlines and ownership checks. Missing later phases are prepared from the observed original invoice. A cleaned-up run cannot silently start over on an already-bound Customer. This is recovery within the same retained run, not an automatic new purchase, runner restart or replacement clock.

`integration/lifecycle.mjs` generates an exclusive run-owned wrapper/config and private capability only under a canonical temporary project root. Installation requires clean dist/deploy outputs and build stamp; it never overwrites a preexisting build. Reinstallation loads the same ownership record and capability. The staged Vite seam selects that config and a dedicated run cache only under the exact local build opt-in; remote bindings stay disabled. The existing E2E build carries only selected fixture selectors, and preview selects the built server config. Production entrypoint, production Wrangler config and bindings stay unchanged.

The staged runner saves sanitized browser output, original listener/provider/native receipts and the primary outcome before cleanup. Cleanup verifies run ownership, unchanged generated entry/config and absence of output/ancestor symlinks, then removes the owned wrapper/config/capability, dedicated cache, dist/deploy outputs and build stamp. It retains evidence and the original clock/Customer until automatic expiry. The source tests exercise generated temporary text fixtures, not an actual Worker build. There is no claim yet that Vite bundled or Wrangler served this overlay; actual bundle/preview, D1 services, Stripe account eligibility and original event delivery remain parent-owned activation gates.

After source application, focused regression entrypoints are `integration/unit.config.mts` (lifecycle/resume only) and `integration/helper-import.config.mts` (original E2E resolver/plugins/conditions, no browser/globalSetup). Root unit registration hunks are deliberately absent: the parent has already absorbed the existing P1/P2 pure registrations. P3/P4 remain TODO.


## Original attachment failure and private followup

The original `stripe-sandbox-renewal-1` remains failed at `sandbox_subscription:attachment_unconfirmed` (exit1/426.500s). Its canceled subscription and cleaned-up run must not resume. Sanitized retained reads at `/tmp/xsaas-promotion-final-validation-20261101/stripe-sandbox-renewal-1-original-clock-{read,events-read}.json` prove one original clock: created event `evt_1UXQdULcluBJMvIOnWHub5o1` carries the original attach key, advancing/frozen_time1793646675 and target1793646974; ready event `evt_1UXQdXLcluBJMvIOX3fH4ZJM` and the authenticated GET retain that clock at1793646974. Both original Customer and Subscription point to `clock_1UXQdTLcluBJMvIOZRZ61Le1`. No boundary command or renewal acceptance occurred. These historical clock events retain their original event API version; the command/SDK pin remains22.6.2/API2026-08-26.dahlia.

The private nine-path followup in `/tmp/xsaas-promotion-final-validation-20261101/clock-attachment-bizeno/` contributes explicit pending/ready selection, read-only pinned-clock observation, native orchestration/browser hooks and authored state/sequence regressions. All followup tests and checks are UNEXECUTED. Source handoff does not accept P2/P3, actual native effects, delivery, failed-invoice recovery or wall-clock scheduler behavior. Main zulupe owns source absorption, the sole finite check/provider window and remaining native renewal acceptance on a separately authorized run.


## Event/time followup SOURCE boundary

The original `stripe-sandbox-renewal-2` remains failed (exit1/440.284s) at `original_event_mismatch`, before native renewal acceptance. Its pending→ready, original boundary/finalization/maturity and actual renewal500USDminor succeeded. The retained authenticated read `stripe-sandbox-renewal-2-original-event-domain-read.json` proves original evt_1UXRRhLcluBJMvIOUX51U65o / invoice in_1UXRRRLcluBJMvIOSTWwGCaj: raw event API2024-11-20.acacia and wall.created1793649788; invoice.created1796241642 and paid_at1796245242 belong to Test Clock time. Its raw event contains corroborating parent and legacy subscription links. These identities and payloads remain intact in the private basis; the canceled/cleaned-up run must not resume.

The private `/tmp/xsaas-promotion-final-validation-20261101/event-version-time-bizeno/` package contributes the shared P2/P3 event proof, retained wall observation fields/original first events, version/time-correct fake transport fixtures, native/replay sequencing regressions and this document plus commerce-facts.md. All new tests and checks are UNEXECUTED. Source handoff does not accept actual P2/P3 financial/service composition, original listener delivery or wall-clock scheduler behavior. Main zulupe alone receives/absorbs SOURCE and owns remaining execution.


## Invoice completeness followup SOURCE boundary

The original `stripe-sandbox-renewal-3` / `renewal-native-r3-20261102` remains failed at `sandbox_subscription_evidence:native_money_reconciliation` (exit1/357.808s), after its event/version/time proof passed. The named sanitized retained read `stripe-sandbox-renewal-3-original-event-domain-read.json` records first invoice `in_1UXS5KLcluBJMvIOQI9mX53q` with subtotal500, discount63 and total/cash437; its Discount is a string reference in the unexpanded current read. Renewal `in_1UXS7RLcluBJMvIOxWrv19vD` has total/cash500 with no discount. Subscription cancellation and retained Clock were authenticated separately; the ended run must not resume or become PASS.

The private `/tmp/xsaas-promotion-final-validation-20261101/invoice-read-completeness-bizeno/` package contributes eleven existing source/test/doc paths and exact baseline/final copies. Its [Task](../../../.controller/promotion/verification/payments/invoice-read-completeness.md) binds bizeno's existing headless session. New counterexamples, state/sequence cases and all checks are UNEXECUTED. Main zulupe owns source reception, the sole scoped execution/provider window and any subsequent actual P2/P3 acceptance. No production monetary normalizer, reader, catalog, key, timing policy, enrollment limit, event/replay or runtime seam change is part of this increment.


## Native original evidence and current projection

A complete history scan writes `history:<scanId>:<invoiceId>` observations. The merged paid projection may therefore carry a history observation ID while the original signed webhook snapshot remains stored. These are separate proofs:

| Proof | Required native evidence | Stable properties |
| --- | --- | --- |
| Original delivery | A processed paid coverage fact and a retained complete paid native snapshot joined to authenticated original provider event IDs | Original invoice, purchase, Customer, buyer, workspace and subscription |
| Current payment | The complete merged native paid projection reconciled against expanded provider invoice/lines/cash | All monetary fields, actual Discount/Coupon/PromotionCode identity, consent and Session lineage |
| Reconciled referral | Exact current selector decision and frozen original award | First-N ordinal, original cash/quantity/terms, original reward and financial source |
| Duplicate recovery | Current decision may be refreshed only through native reconciliation; pinned original award stays retained | No additional grants, buckets, ledger, sources, fulfillments, claims or rewards |

```mermaid
sequenceDiagram
  participant Event as Signed webhook
  participant Store as Native facts/snapshots
  participant History as Complete history scan
  participant Referral as Native referral reconciliation
  participant Check as Financial acceptance
  Event->>Store: Original processed coverage and original snapshot
  History->>Store: New history observation, same payment identity
  Store->>Referral: Current merged paid projection
  Referral->>Referral: Refresh decision evidence; retain original award
  Check->>Store: Prove original event independently of latest observation
  Check->>Referral: Compare current decision and frozen financial source
```

Main counterexamples retain the original failures: the complete discounted-first SDK read failed `native_money_reconciliation` on the old providers, and the history-projection sequence failed `original_event_native_join` on the old acceptance code. The subsequent synthetic fixture initially omitted native reconciliation's current decision evidence refresh, producing `native_rebate_ordinal`; that original 226-pass/1-fail receipt is retained. The corrected fixture retains the original award, updates only the current decision evidence as production does, and adds a stale-decision refusal. The affected native file now passes24/24. The other seven scoped files passed204/204 before that fixture-only correction. These are scoped source checks, not actual P2/P3 provider acceptance.


主控最新代码检查（2026-11-02 21:28 UTC）：读取完整性与原始事件/最新历史投影职责修正已精确接入root及冻结Stripe候选。旧代码有效反例分别复现金额完整性与原始event join失败；修正后唯一unit范围8files228case（未变七文件204+最后native24，非累计重跑），冻结候选定向types、精确10path lint、原E2E解析图helper import1/1均通过。原初始226pass/1fail及root类型检查中止记录保留，不放宽金额/身份/次数/账本断言。完整凭证见[读取完整性Task](../../../.controller/promotion/verification/payments/invoice-read-completeness.md)、[原始与当前投影模型](./payment-renewal.md#native-original-evidence-and-current-projection)。P2r3仍RED；真实P2续费、P3失败/认证恢复仍待原有其他领域浏览器运行清理后的串行执行；这些检查不是provider接受。


真实P2r4主控接受（2026-11-02 21:57 UTC）：`stripe-sandbox-renewal-4` / `renewal-native-r4-20261102` 实际exit0/791.816s；构建阶段较此前慢，未放宽任何业务timeout或金融断言。后台原Coupon/Code创建与操作、首单500/63/437付款及购买500积分、原邀请waiting→credited437、同Customer/Subscription Clock挂载pending→ready、原续费invoice实际paid500与原event listener送达、原生provider-clock服务成熟返利500、重复恢复均完成。main独立authenticated GET与闲置D1核验：purchase1/paymentFacts3/referralReceipts2，source/fulfillment/grant/bucket/ledger各3，grant金额437/500/500，逐五分量账本守恒，与运行最后checkpoint逐项一致。原subscription canceled、Code inactive/used1、Coupon missing、Catalog/runtime/fixture/private能力清除，18882/18788及候选进程均空闲；Clock保留到自动过期，清理不隐含退款。完整回执 `/tmp/xsaas-promotion-final-validation-20261101/stripe-sandbox-renewal-4-main-acceptance.json`。旧P2r1/r2/r3仍RED；本轮不证明wall-clock scheduler、年度/trial或任意产品组合。P3 decline/auth尚待各自真实闭环。

只读结构复核另确认一个条件可达风险：default runtime在历史多页刷新未完时重选原credited付款，可能接受incomplete_history并触发R2永久hold；后来eligible不自动解hold。当前单Customer/两invoice/单Session页P2没有触发，不能据此宣称多页分支已通过。私有状态链与现有测试缺口见 `history-refresh-source-review-bizeno.md`；主控继续在[Commerce设计审查](../../../.controller/promotion/verification/payments/commerce-design-review.md)管理有限补证，尚未运行该反例或修改生产政策。


## P3 original failure: delivery progress is separate from event content

The first real decline run `stripe-sandbox-recovery-decline-1` / `recovery-decline-native-r1-20261102` remains failed (exit1/609.288s) at `sandbox_invoice_recovery_replay:original_replay_event`. Its first two payments and native renewal succeeded; the third original invoice was open/paid0 with a real card-declined event, and the native unsettled observation returned before replay. Independent authenticated read proves that re-fetching the exact original failure event changed only `pending_webhooks` from1 to0; `data`, API version and `created` are unchanged. The installed Stripe declaration `esm/resources/Events.d.ts` defines this field as delivery progress. An exact-whole-envelope comparison incorrectly rejects successful delivery acknowledgement.

Main received the three-path increment with exact fresh baselines in root and the fixed candidate. The tests-only old-code run failed both modern/legacy acknowledgement cases (20 other cases unselected). With the correction, all four P3 checks files pass (74/74, exit0/36.451s), including delivery counts and unchanged identity/version/time/body/account/status guards; scoped candidate TypeScript passes (23.359s). Type-aware lint of the exact two changed TS paths passes (27.699s); complete renewal helper import through the original E2E resolver/plugins/conditions passes (1/1, 3.314s, no browser/globalSetup). The independent successful-recovery reader uses the same delivery/business distinction, with a retained original source copy. No production financial service changed. A new actual decline run and authentication run are still required; neither P3 recovery nor SCA completion is accepted, and the ended r1 is never resumed.


## P3 decline-r2: append-only payment stream is separate from frozen assets

`stripe-sandbox-recovery-decline-2` / `recovery-decline-native-r2-20261102` ended exit1/618.331s at `sandbox_native_invoice_recovery_evidence:original_changed:events`. It passed the original failure observation and duplicate failure-event replay after the delivery-progress correction. Independent authenticated GET then proves the same third Invoice and original PaymentIntent actually paid500; all three original invoices are paid437/500/500. The subscription is canceled, both exact owned methods detached, original failure immutable content unchanged and Clock retained. The entire journey remains RED: no final `p3-recovered.json` was written, and the paid/late-failure replay tail was not reached. The successful-recovery-only reader returned ENOENT for the absent checkpoint; that outcome is retained, not synthesized into success.

Independent idle-D1 read proves original source/fulfillment/grant/bucket/ledger rows exactly equal the P2 checkpoint, amounts437/500/500 and every ledger component conserved. Three paid coverages exist; third referral is ineligible/payment_limit with no award. The12 original Billing events are unchanged and retained; final14 includes the legitimate third payment.paid plus owned cleanup payment.canceled. The current validator freezes the entire event collection together with assets, so it confuses permitted append with modification. The finite correction must preserve original events, prove exact added events from native payment facts and require no growth after replay; deleting event assertions or allowing arbitrary additions is unacceptable. Existing headless bizeno prepares private SOURCE only under the [P3 Sandbox Task](../../../.controller/promotion/verification/payments/p3-sandbox.md). No production financial policy changes.

Receipts: `/tmp/xsaas-promotion-final-validation-20261101/stripe-sandbox-recovery-decline-2-{provider-partial-read,independent-partial-native-read,event-stream-difference-read,resource-cleanup-read,overlay-cleanup-read,main-cleanup-window-read}.json`. Candidate processes0,18882/18788 idle, marker/private capability/runtime absent. Root docs may advance independently; running candidate was never hot-synced.


The history-refresh risk is now executed evidence, not just a SOURCE prediction: `unit-history-refresh-original-red-1` (5pass/1fail) and `integration-history-refresh-original-red-1` (5pass/1fail,6 unselected) both fail only the two-Session-page benign-refresh invariant. The funded original becomes permanently blocked at the second call and stays blocked after eligible returns. One-page and four known-negative controls pass at both layers. `integration-history-accepted-review-control-1` passes3/3, proving an actually accepted review still must remain permanently held. No production correction has landed. Headless tevonu owns a private minimal pre-acceptance continuity correction; see the existing [Commerce design Task](../../../.controller/promotion/verification/payments/commerce-design-review.md) and `history-refresh-counterexample-bizeno/main-executed-counterexample.json`.

## P3 billing events: immutable originals and bounded append

The decline-r2 evidence above motivates separating preservation of original rows from an exact new-payment append. It does not authorize resuming the ended run; cleanup cancellation remains separate from an accepted recovery checkpoint.

The native producer is `commerce/stripe.ts` → `processPaymentFact` in `commerce/payments.ts` → `writeBillingChange` → `buildBillingEvent`. The fact INSERT and payment audit are in the same D1 batch. `onlyWhenPreviousChanged` observes `changes() = 1` from the preceding intake, while eventId conflict handling preserves the first immutable event. Repeating an existing provider event/object must not append an audit or rewrite its createdAt. Original-event wall occurredAt and provider-clock coverage boundaries remain distinct.

| Checkpoint | Required event contract |
| --- | --- |
| Any P3 observation | Every baseline event ID occurs exactly once with its complete original row unchanged, including sequence, actor, timestamps, change and all nullable links. Current IDs and positive integer sequences are unique. Collection ordering may differ. |
| Third invoice failed/action-required | No new billing event or payment coverage fact. The native route records the monetary failure observation without invoking paid coverage intake. Existing asset/Claim/Reward/source/fulfillment/grant/bucket/ledger guards remain exact. |
| Third invoice recovered paid | Each newly processed native third-invoice paid fact has exactly one new payment.paid audit, and every added audit has exactly that fact. The native identity is payment:[provider,account,mode,eventId,objectId]; requestKey is payment:eventId:objectId. Require the original purchase/target, provider actor/account, schema1, paid reason/change, exact productRef and coverage, fact/provider-event wall occurredAt, and createdAt equal to that same-batch fact's createdAt. Unused operation/grant/fulfillment/package/meter links remain null. New sequence exceeds the maximum retained baseline sequence; gaps need not be contiguous. |
| Duplicate or late-failure replay after recovery | The entire accepted event collection is unchanged, including legitimate new paid events already accepted. Payment-fact population and every column remain unchanged except that an already completed third-invoice paid fact may retain or advance processedAt under the completion contract below. Original P2 fact rows stay fully unchanged. A second otherwise well-joined paid event is still growth relative to that fixed replay checkpoint. All original financial populations remain unchanged. |
| Cleanup subscription cancellation | The native producer legitimately emits payment.canceled for a new cancellation fact. That event belongs to cleanup evidence; it is not allowed as a third-paid recovery append and cannot turn a failed/ended run into PASS. |

The private SOURCE package `/tmp/xsaas-promotion-final-validation-20261101/p3-event-stream-bizeno/` binds bizeno's existing headless session to main request69666. It changes only the P3 evidence verifier, its native-shaped event/fact fixture and regressions, an existing native SQL event-intake test, and this guide. Synthetic paid checkpoints now include the real native event descriptor, rather than unrealistically retaining a constant event population. The native SQL test exercises the actual process/fact/event batch and replay under the existing SQLite adapter; it is not Cloudflare D1 or provider acceptance. All new tests remain UNEXECUTED; root/candidate reception and execution belong to main. The pending_webhooks repair, original versions/bodies/times, monetary and R2 guards, and the separate historical-multipage test package are unchanged.

### Completed payment processing on replay

The verified webhook calls `handleStripeEvent` → `handleCommerceStripeEvent` without an event-ID shortcut. Repeating invoice.paid therefore reaches `processPaymentFact` again. The existing intake remains immutable and appends no audit, but successful processing calls `markProcessed`, setting processedAt to that invocation's runtime now and nextAttemptAt to null. createdAt and raw fact are intake evidence; processedAt records the latest completed processing. It is neither the provider payment time nor the provider-clock coverage boundary. Purchase projection updatedAt has a separate responsibility and is not an immutable payment-fact column.

P3 admits only nondecreasing safe-integer processedAt at or after the unchanged createdAt, on the same existing third-invoice paid row. Both prior and current rows must already be completed with nextAttemptAt null. Null-to-completed recovery, a scheduled prior/current retry, backward time or any other field change is outside this replay exception. Full-row comparison retains row ID, scoped provider event/object identity, raw fact, status, coverage, occurredAt, createdAt, nextAttemptAt and any additional column. Original P2 rows, accepted events, money and all assets retain their existing exact guards; failure observations still create no paid coverage.

The independent follow-up SOURCE package `/tmp/xsaas-promotion-final-validation-20261101/p3-processing-progress-bizeno/` binds the same existing headless bizeno session to main request72636. Its native SQLite test calls the actual intake three more times with increasing runtime now, requiring only the third row's processedAt to change while complete raw facts, original P2 rows, events and assets stay equal. Its valid P3 fixture is an old-verifier counterexample for replay_changed:paymentFacts; reverse controls reject invalid processing progress, every other fact column, original P2 changes and financial/event mutations. These follow-up tests are UNEXECUTED SOURCE; main's reception/execution of the preceding event package is separate. No production service changes or real P3 acceptance are claimed.

### Authentication attempts and native aggregate state

An authentication experiment requires the original PaymentIntent to be requires_action. This provider attempt state does not dictate a pending native payment summary. The native monetary adapter records invoice.payment_failed as a failed observation and invoice.payment_action_required as pending, each for the same canonical invoice. `mergePaymentSnapshots` chooses settled evidence first, otherwise failed before pending; both original nonpaid observations therefore merge to failed regardless of delivery order or duplicates. Each remains unpaid with null paidAt and eligible cash/refund. The original auth-r2 failure at unsettled_native_side_effect remains RED; main separately accepted decline-r3. This SOURCE change is not authentication recovery or completed SCA evidence.

The P3 verifier reconstructs each observed unpaid snapshot with the shared native normalizer after joining and validating its exact original provider event, then uses the shared native merge to derive the expected summary. It does not add a permissive failed/pending state list or copy merge priority. Unknown/foreign observations, a state inconsistent with its original event, paid cash/time, third coverage or receipt, and any asset/ledger/event growth still refuse. Provider action-required and zero-cash proof, original P2 protection, immutable billing events and the completed processedAt contract remain independent guards.

For dual auth originals, the existing caller retains and verifies both original nonpaid deliveries, replays failed/action twice before recovery, and uses paid → failed → action → paid after the same invoice/PaymentIntent settles. Each replay call stays within the original four-event ceiling. A single action-only auth observation retains the existing sequence; decline still rejects action events. More than one original event per auth nonpaid type or a cross-type duplicate ID stops for review. Every replay re-retrieves the exact original event and retains the complete immutable version/time/body/scope/signature checks, with only pending_webhooks delivery progress excluded as before.

The private `/tmp/xsaas-promotion-final-validation-20261101/p3-auth-native-state-bizeno/` package contains the finite verifier/caller/fixture/test delta, retaining main's first-paid checkpoint and readonly fixture repairs. Its dual-event old-verifier and old-replay positives, reverse controls and complete auth runner composition through paid/duplicate/late observations are all **UNEXECUTED SOURCE**. The composition uses the actual SDK signature, shared native normalization/merge and native event descriptor with synthetic persistence; it is not a real webhook, SQLite/D1 or provider trial. Main owns all execution, actual delivery/convergence and cleanup acceptance.


### 主控事件流定向检查与处理投影边界（2026-11-02）

事件流三TS路径已精确接入root/固定候选，仅追加原命名文档段落。旧验证器positive反例实际exit1/4.026s，命中`original_changed:events`。新五文件初检109pass/1fail，唯一失败来自runner假端点重造已持久化paid intake的createdAt；main只修该夹具保留首paid checkpoint，原断言未放宽。最终native41/41，加四个未变化文件69例，唯一范围5files110pass；定向types7.305s、三路径lint39.223s、原入口helper import1/1/5.374s均exit0。完整来源与原RED见`p3-event-stream-bizeno/main-scoped-acceptance.json`，这些不是provider接受。

真实r3暂未启动：沿`packages/saas-server/src/runtime/http/webhooks/stripe.ts`→`handleStripeEvent`→`handleCommerceStripeEvent`→`processPaymentFact`→`markProcessed`核对，原事件重放仍调用已存在fact的处理流程，`processedAt`按当前处理时间更新；原始fact、createdAt、事件、金融资产不应变化。现P3 prior对paymentFacts整行等同比较可能混淆不可变事实与处理投影。bizeno另交最小私有SOURCE与原生SQLite反例/负面控制；只在原生契约支持的已完成处理时间范围修正，不放开nextAttemptAt或任何身份/金额/覆盖字段，不改生产服务。原r1/r2保持RED，paid/late replay及authentication真实场景仍待。


主控定向执行（2026-11-03 01:05 UTC）：旧码两个positive反例实际exit1/4.793s，分别命中unsettled_native_side_effect与original_replay_event。修后native108/replay35/provider28均已执行通过（不叠加重跑）；45新增例全部实际执行。首次类型检查两处readonly夹具RED保留，只改为替换记录，原断言不变；最终types0/5.948s、六路径type-aware lint0/30.861s、原E2E helper import1/1/3.453s。完整凭证p3-auth-native-state-bizeno/main-scoped-acceptance.json。没有修改生产金融政策；真实auth-r1/r2仍RED，新认证恢复、浏览器SCA和最终root图不由这些定向结果替代。


### 真实认证恢复r3独立接受与主仓库接收（2026-11-03）

`stripe-sandbox-recovery-authentication-3` / `recovery-auth-native-r3-20261103`实际exit0/670.187s。main独立Stripe GET确认原第三invoice/PaymentIntent恢复实收500；原invoice.payment_failed、invoice.payment_action_required、invoice.paid完整不可变内容均一致，三原event真实listener200；未付款四次与付款后四次原事件重放全部200。闲置D1逐项匹配最后checkpoint与原P2金融行：purchase1/paymentFacts5/referralReceipts3，第三ineligible/payment_limit无奖励，source/fulfillment/grant/bucket/ledger各3、grant437/500/500，五分量账本守恒。

原subscription canceled、两owned方法detached、Code inactive/used1、Coupon missing、Catalog/overlay/runtime/private authority和18882/18788/候选进程清理独立核验。回执`/tmp/xsaas-promotion-final-validation-20261101/stripe-sandbox-recovery-authentication-3-main-acceptance.json`。只接受成功测试方法替换后同账单恢复；不声称完成浏览器3DS/SCA挑战、wall-clock scheduler、年度/试用或任意产品组合。原auth-r1/r2和decline-r1/r2仍RED。

原生架构及独立修正已经实际收到主仓库，不再只有临时SOURCE：16项历史刷新修正、认证/权限补全、原生P3 SQL测试、审校后的九处文案和API-Key收尾已合入；保留最新原生HTTP路径、required DI、类型修正和40个退休入口不存在。已在主仓库精确记录48key实际agent审校，剩余review问题0，canonical i18n→config→clients/Actions均exit0。实际接收凭证`/tmp/xsaas-promotion-final-validation-20261101/actual-root-reception-20261103/`。本版133文件core unit与52文件真实D1、同版浏览器/最终audit尚待执行；旧版本结果不跨图继承。
