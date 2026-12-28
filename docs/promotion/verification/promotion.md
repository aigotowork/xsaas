# Promotion qualification verification

> [文档地图](../../README.md) · [领域入口](README.md)

Owner: `promo-core-zipune`, with `promo-engagement-lefoza` for account facts, invitations, welcome enrollment and check-ins. Campaign/code persistence review: headless `promo-core-state-nekuza`. Native declarations in [`contracts.ts`](../../../packages/saas-server/src/modules/promotion/contracts.ts) own interfaces; [core behavior](../core/README.md), [campaigns](../core/campaigns.md) and [codes](../core/codes.md) own semantics. The [scenario catalog](scenarios.md) assigns PB identities. This record separates executed isolated evidence from pending real D1, generated Client and browser acceptance.

Detailed local review records: [Engagement](../../../.controller/promotion/verification/engagement.md) and [campaign/code lifecycle](../../../.controller/promotion/verification/promotion/core-lifecycle.md). They retain initial gaps, fixture failures and exact execution scopes; this document combines their domain obligations without treating their adapters as actual D1 runs.

## Native model and invariants

| Object | States / identities | Events and guards | Durable invariant |
| --- | --- | --- | --- |
| Campaign | `draft`, `active`, `paused`, `ended`; publication pointer is independent | create, update draft, publish, set active/paused/ended; optimistic version, released-resource readiness, terminal end | Publishing never activates. Released terms never change. Stale writers create no orphan revision. Repeated state requests do not consume a version. |
| Invitation candidate / registration | absent/live/expired candidate; absent/unverified/verified registration snapshot | first valid candidate, explicit-code precedence, live inviter, new-account batch, first trusted verification | Existing accounts never backfill attribution. Registration and canonical verification/snapshot writes are atomic. Disabled first verification freezes an empty offer snapshot. |
| Claim | absent → admitted; no update/cancel operation | trusted actor/source/target, current release or authoritative enrollment, window, counts, budget, code limits | Actor/request pins meaningful parameters; business identity excludes revision. A refusal writes zero Claim/Reward rows. |
| Enrollment | absent → frozen qualification, optionally linked Claim | first-verification snapshot, source/beneficiary matching, recovery against frozen release | Pause/end/disabled acquisition cannot rewrite an old promise. Enrollment link and all scheduled rewards commit with Claim. Payment facts may have multiple sources and do not occupy the one-time link. |
| Onboarding progress | derived waiting-workspace/enrolled/pending-claim/linked/rejected/processed | canonical verification, frozen snapshot, ban guard, bounded fair recovery scan, sibling completion | Workspace fills once, source/target/revision/anchor stay fixed, completion time is write-once. One sibling or account failing does not replace committed identities. Empty snapshots and recorded permanent refusals are terminal. `already_claimed` completes the fixed enrollment rather than leaving an endless pending scan. |
| Check-in eligibility | derived ready → accepted → current-period wait → next-period ready | campaign timezone or acceptedAt rolling interval; current predecessor and stable period | Revisions and missed intervals do not multiply claims. Reward success/expiry never changes the check-in clock. |
| Code / batch | enabled → disabled; future → ready → expired independently | code normalization, source-bound redemption, per-code/user/batch/campaign limits | First disable time persists. Existing request replay survives disable/expiry. Unused codes resolve the latest release, committed receipts retain their original release. |
| Payment authorization | current receipt `waiting`/`eligible`; `review`/`ineligible` refuse | identity/version/source/enrollment/award terms, integer retained/revoke split; payment time within frozen enrollment window | Receipt checks run in preflight and the conditional Claim INSERT. Stale dispatch creates no gross source. Partly refunded admission starts blocked with `source_hold_pending`. |
| Shared campaign usage | package Claims UNION adopted nonnull checkout snapshots | total campaign count, actor total, actor period; reward promise budget | No-offer checkout receipts occupy zero slots. Checkout occupies one count and zero reward budget. Total and period caps are independent. Cancellation/refund never reopens reserved promise budget. |

Claim outcomes are immutable receipts, not a mutable success/failure status column. Reward processing (`pending`, `processing`, `succeeded`, `blocked`, `canceled`) is verified by [Entitlements](entitlements.md); claim recovery returns its current reward projection without creating replacements. Provider preparation and payment projection belong to [Payments](payments.md).

## Transition and guard coverage

Evidence labels: **existing** = retained prior test; **new/passed** = added in this verification and executed; **authored/unrun** = real adapter source awaiting parent execution; **pending** = assigned evidence not yet accepted; **N/A** = no such native transition.

| Scenario | Transition / refusal / boundary | Isolated native evidence | Real adapter / external boundary |
| --- | --- | --- | --- |
| [PB-CAMPAIGN-01](scenarios.md#pb-campaign-01) | Unpublished/published draft, active, paused, ended × update/publish/state commands; same-state replay; stale CAS; immutable release history and historical check-in key | Existing campaign policy/checkout tests; new/passed production SQL 5×5 lifecycle matrix, stale/intervening writers, publication rollback/race, removed/reintroduced key and discovery/page boundaries | Existing publication race and rollback in `promotion-core.test.ts`, authored/unrun. Provider readiness is a local resource predicate; no live Stripe claim. |
| [PB-DISCOUNT-01](scenarios.md#pb-discount-01) | Unbound draft → bound prepared resource → exact ready resource → published → active; wrong release/disabled resource refuse | New/passed production SQL using actual local resource store/readiness path; refusal preserves pointer/version | External Stripe preparation, unknown outcomes and provider I/O owned Commerce. |
| [PB-WELCOME-01](scenarios.md#pb-welcome-01) | New registration without invitation → first trusted verification → frozen offers; campaign/publication/time/ban guards; disabled snapshot remains empty | Existing Auth/candidate tests; new/passed actual SQL first-verification state/time matrix and failed verification batch rollback; service verification/ban guard table and empty-snapshot terminal sequence | `promotion-engagement.test.ts` contains real verification snapshot and frozen promise recovery, authored/unrun. Full two-package credit/trial recipe remains parent/Rewards acceptance. |
| [PB-REFERRAL-01](scenarios.md#pb-referral-01) | Valid inviter/new invitee attribution, explicit precedence, fixed personal beneficiary; no legacy backfill | Existing account/candidate SQL and welcome/referral composition; new/passed store write-once target/revision/source/anchor assertions | Actual dual-beneficiary Grant/Bucket/ledger path belongs parent/Rewards; no mock Claim sink is counted as asset delivery. |
| [PB-CHECKIN-01](scenarios.md#pb-checkin-01) | Inclusive campaign start, exclusive end; registration conditions `[after,before)`; rolling exact interval/current predecessor; calendar timezone/DST; revision → wait → boundary → missed-period trace | Existing selector/period tests; new/passed registration endpoint table, two full calendar/rolling service traces; existing production SQL rolling sequence | Existing same-day revision and rolling races, authored/unrun. Independent asset expiry belongs Billing. |
| [PB-CHECKIN-01](scenarios.md#pb-checkin-01) | Shanghai midnight at adjacent UTC milliseconds → two independent sources/assets; each expires at original time +2 days; retry cannot revive either | Existing period/service boundaries remain passing; new cross-domain source is authored only | `tests/integration/promotion-check-ins.test.ts`: real Check-ins→Core→Rewards→Billing, two Claim/Reward/Grant/Fulfillment/Bucket chains; effective balance 40→20→0, first expired while second remains credited, expired consumption refused, unchanged grants, per-bucket ledger conservation. **Unrun**; balance reads do not promise to mutate raw bucket components. |
| [PB-COMBINED-02](scenarios.md#pb-combined-02) | Suspended/unverified/disabled, wrong personal target/resource, wrong event, missing campaign/rule → no admission | New/passed parameterized preview/mutation refusal table with zero durable rows | Actor authentication/permission derivation is a separate registered API concern; [Permissions](permissions.md). |
| [PB-RECOVERY-01](scenarios.md#pb-recovery-01) | Same actor/request + identical parameters → original receipt; changed target/resource/source/period/enrollment/code/predecessor/product/registration → conflict | New/passed immutable command table; existing concurrent receipt replay; new/passed recovery after end/disable/suspension/unverification returns original identities/current reward state | Existing D1 same-key race and finite replay, authored/unrun. Browser recovery must keep original command identity; [Browser](browser.md). |
| [PB-WELCOME-02](scenarios.md#pb-welcome-02) | Claim + every finite occurrence + Enrollment link commit together; later occurrence failure rolls all back; original command can recover; a new release cannot replace the enrollment's revision/schedule | Existing finite reservation/enrollment SQL tests; new/passed later-occurrence abort → zero rows/null link → successful retry and old-release recovery | New D1 later-occurrence failure/retry source, authored/unrun; no production migration or schema change. |
| [PB-WELCOME-02](scenarios.md#pb-welcome-02) | Actual reward states drive progress; future/blocked/canceled/planned is not credited balance; partial sibling completion resumes original requests | New/passed service persisted-state table, unadmitted progress, sibling restart and multi-user failure isolation; native store rollback/write-once completion/fair scan | Service fixtures prove orchestration, while native store tests execute production SQL. Seven-period real asset/expiry recipe is not proven by the three-period admission fixture. |
| [PB-RECOVERY-01](scenarios.md#pb-recovery-01) | Fixed enrollment receives a permanent refusal → rejection recorded and processed; a retry after 90 days cannot re-admit even when the downstream service would now succeed | New/passed eight-code service table: budget/cap/ineligibility/missing record/invalid input/target/request conflict/`already_claimed`; one original enrollment, zero new receipts, no second Core call | Engagement fixed the previously omitted `already_claimed` terminal classification. Temporary availability refusals and thrown errors retain their separate recovery path. |
| [PB-RECOVERY-01](scenarios.md#pb-recovery-01) | Welcome/referral-registration authority accepts only its frozen actor/source/beneficiary; onboarding also accepts its original verification source; missing enrollment/changed source/changed actor refuse | New/passed native SQL enrollment/source matrix with durable link or zero-effect assertions | Engagement selects and persists the authoritative enrollment; core consumes it without reconstructing attribution. |
| [PB-COMBINED-01](scenarios.md#pb-combined-01) | Shared campaign/user/period last slot; no-offer exclusion; unrelated campaign isolation; checkout budget zero | Existing usage-population test and campaign last-slot interleaving; new/passed user total and user-period interleavings after preflight | Existing real D1 mixed-population and last-slot source, authored/unrun. Bidirectional Checkout adoption and generated Client cross-domain path owned parent/Commerce. |
| [PB-COMBINED-02](scenarios.md#pb-combined-02) | Exact finite budget succeeds; overflow refuses; canceled rewards do not release reserved budget | Existing reservation/race tests; new/passed canceled commitment budget retention | Existing real D1 pending-promise budget race, authored/unrun. Refund ledger effects owned Commerce/Entitlements/Billing. |
| [PB-REDEEM-01](scenarios.md#pb-redeem-01) | Batch across different codes/users, per-code total/user and campaign-user caps; inclusive code start/exclusive end; code/batch disable including post-preflight races; original replay after all closures | Existing batch last-slot/future-code tests; new/passed Codes→Claims production SQL allowance/control matrix, window/disable/replay, latest release, 100-code issuance/paging and whole-batch rollback | Existing D1 multi-code race/disabled replay, authored/unrun. API/UI identity surfaces owned parent/Surfaces. |
| [PB-REDEEM-01](scenarios.md#pb-redeem-01) | Limited allowance N=3: six simultaneous same-key calls occupy one source; next distinct key reaches N−1; two distinct contenders yield exactly one Nth receipt and one N+1 refusal; committed replay and changed-code conflict do not move the cap | New/passed parameterized actual Codes→Claims SQL traces for per-user/code/batch populations; each checkpoint asserts Claim/Reward counts, budget and original IDs | Three matching real-D1 source traces authored/unrun. Distinct actors isolate the code total; distinct codes isolate the batch total. |
| [PB-REFERRAL-01](scenarios.md#pb-referral-01) | One frozen invitee registration/beneficiary: simultaneous same keys replay one source; different keys cannot repeat its benefit; changed beneficiary under original key conflicts | New/passed production SQL sequence asserts original Claim/Reward identities, fixed referrer target, one enrollment link and unchanged budget | Matching real-D1 source trace authored/unrun. Attribution itself remains owned by Engagement. |
| [PB-REBATE-01](scenarios.md#pb-rebate-01) | Only current eligible/waiting receipt authorizes; review/ineligible/stale identity/version/request refuse; award fields stay pinned on replay; payment window `[startsAt,paymentsUntil)` uses actual paidAt | Existing same-batch review/refund race, terms mismatch and full-refund tests; new/passed receipt status, invalid authorization/quantity split, award replay and frozen payment-window endpoint tables | New D1 review/partial refund after preflight and current-version recovery, authored/unrun. Native payment-history selection owned Commerce. |
| [PB-REFUND-01](scenarios.md#pb-refund-01) | Partial refund before admission starts held; full refund creates no gross source; already committed source replays after review/version change | Existing SQL initial hold/no-source/replay tests; new/passed rejection of fractional retained, negative revoke, inconsistent quantity sum | New D1 persisted hold assertions, authored/unrun. Scheduler must not grant held sources; Entitlements owns execution/reversal evidence. |
| [PB-RECOVERY-01](scenarios.md#pb-recovery-01) | Claim reads, keyset pages and latest-rule receipt remain actor/campaign scoped; equal timestamps do not duplicate/skip rows | New/passed production SQL read-scope/equal-timestamp paging sequence | Registered API visibility and independent browser DB assertions owned parent/Surfaces. |
| All | Claim deletion, Claim mutation, ended → active/paused, disabled Code → enabled | **N/A**: no Claim mutation/reactivation operation; campaign terminal refusal/code monotonic disable are tested rather than inventing transitions | No test-only transition is added to production. |

## Executed evidence and runnable acceptance

Executed in the shared workspace, focused files only:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/claims/policy.test.ts \
  packages/saas-server/src/modules/promotion/claims/service.test.ts
```

Result at 2026-11-01 13:28:37 local: **20 policy + 65 service tests passed**. After adding the enrollment authority matrix and old-release trace, the affected service file was rerun alone:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/claims/service.test.ts
```

Final service result: **76 passed**, 13:30:49; policy remains unchanged at 20 passed. Added evidence is derived from the guard/identity/rollback traces above; the number does not establish state completeness. Service tests execute production SQL against `node:sqlite`, using metadata-derived tables/indexes and one explicit transaction per emulated D1 batch. A `beforeBatch` hook inserts a competing durable change after preflight. This proves SQL predicates and ordered outcomes on SQLite; it does not prove D1 sessions, distributed concurrency or actual D1 batch behavior.

Campaign/code child executed the new files only:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/campaigns/lifecycle.test.ts \
  packages/saas-server/src/modules/promotion/codes/service.test.ts -t PB-
```

Final PB-selectable run passed **63** tests: campaign **38**, code **25**, 5.10s, 13:32 runner time. Their shared test adapter executes production Drizzle and Claims SQL on metadata-derived SQLite tables; package validation is injected, local discount-resource readiness is real, and provider I/O is absent. Earlier fixture transport failures in both child/Engagement stores were corrected to asynchronous D1-shaped `run()` results, preserving expected business assertions.

Engagement executed:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/onboarding/store.test.ts \
  packages/saas-server/src/modules/promotion/onboarding/service.test.ts \
  packages/saas-server/src/modules/promotion/referrals/tests/referrals.test.ts
```

Initial review affected files passed **5 + 34 + 31 = 70**, 3.22s. Check-in service passed **18** earlier in the same round and was unchanged afterward; that initial combined command had store-fixture failures, so it is not reported as a passing whole run. Engagement added 41 cases; its prior 99 unaffected policy/period/Auth/candidate cases retain earlier evidence, not a fictitious full 140-case rerun. Its [task](../../../.controller/promotion/verification/engagement.md) owns the detailed state/PB/fixture record.

Real D1 source is [`tests/integration/promotion-core.test.ts`](../../../tests/integration/promotion-core.test.ts): **19 authored tests, unrun by this owner**. Initial additions cover a later finite reward failure/rollback/retry and two post-preflight authorization changes; acceptance follow-up adds three limited-redemption traces and one frozen referral-source contention trace. The financial cases use the real D1 binding/session for reads and batch writes; a narrow typed wrapper delays the first batch to persist the competing receipt update. All assertions follow campaign/enrollment/claim/reward identities and check counts, reserved budget, link or hold state. The rollback trigger is uniquely named, restricted to its fixture campaign, and removed in `finally`.

Parent execution, in its isolated acceptance environment after the shared migration fixture is ready:

```sh
pnpm run test:integration -- tests/integration/promotion-core.test.ts
```

Engagement D1 source: [`tests/integration/promotion-engagement.test.ts`](../../../tests/integration/promotion-engagement.test.ts), three authored cases including the new first-claim-after-end/disable trace, all unrun this round. Run through the same integration runner in the parent window.

Do not infer a D1 pass from the unit commands. Global checks, migration generation/application, generated public/admin Client execution, live provider results and browser journeys were not run here. Parent owns the coordinated execution window and [combined acceptance](README.md). Client/API success must be paired with persisted source, award, grant, ledger and order assertions from the scenario catalog; a mocked Client response is insufficient.

## Outstanding owned handoffs

The domain state reviews and isolated evidence above are ready; no domain behavior change was needed. Parent owns real D1 execution and generated public/admin SDK acceptance. Parent/Commerce own the real bidirectional mixed-admission race. Parent/Surfaces own administrator configuration and customer Claim/Code journeys plus independent D1 assertions. Entitlements owns held-source non-granting and refund recovery. Billing/Rewards own actual trial/quota/credit assets and full seven-period/expiry recipes. Until those sources and runs are accepted, this document records focused native evidence, not end-to-end acceptance.

## Acceptance lint repair and bounded concurrency follow-up

The parent's first candidate lint failed. Core repair separates claim context loading, payment authorization and code qualification into cohesive local functions, preserving preflight ordering and the original conditional INSERT authorization query. Unused schema internals/native declarations are local or removed; schema-derived command types now annotate the parsed commands that consume them. The exported batch limit supplies the real boundary fixture. The SQLite test adapter implements the native D1 interfaces directly, and the real-D1 interleaving helper forwards explicit typed methods; neither uses chained assertions or reflection to bridge the protocol. The moved checkout-fixture import belongs to Commerce's separate patch. Surface API schema exports belong to Surfaces.

Executed after the production refactor and typed adapter repair:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/claims/service.test.ts \
  packages/saas-server/src/modules/promotion/campaigns/lifecycle.test.ts \
  packages/saas-server/src/modules/promotion/codes/service.test.ts
```

**139 passed** (76 Claims, 38 campaign, 25 Codes), 14:58:24 runner time, 6.59s. After adding only the four missing bounded-concurrency cases, affected files were rerun:

```sh
pnpm exec vitest run --config vitest.unit.config.ts \
  packages/saas-server/src/modules/promotion/claims/service.test.ts \
  packages/saas-server/src/modules/promotion/codes/service.test.ts
```

**105 passed** (77 Claims, 28 Codes), 15:00:42 runner time, 7.91s. Campaign remained unchanged after its passing run. The earlier policy20 and Engagement evidence above were not globally rerun. No lint/typecheck/D1/global/provider/browser command was run by this owner; the parent must rerun acceptance against the precise candidate-relative repair patch. Counts identify executed scope; the tables identify the actual state and sequence obligations.


## Engagement acceptance follow-up

Engagement's [owned record](../../../.controller/promotion/verification/engagement.md) and `/tmp/xsaas-promotion-engagement-20261101/handoff.md` add the terminal and cross-domain obligations above. The eight permanent-refusal categories now include `already_claimed`; all remain complete when retried 90 days later with a downstream service that would otherwise accept. This is a narrow production correction to the former unbounded pending-recovery behavior, separate from Core's behavior-preserving preparation refactor.

Owner-reported focused runs: seven affected onboarding/candidate/check-in/Google files **103/103** (7.94s); Passkey plus referral SQL **33/33** (3.16s); final onboarding service **35/35** (1.50s). The last service result replaces the earlier 34 cases, and overlapping runs are not added together. Passkey changes isolate analytics request/producer I/O while retaining account-created/session assertions; no timeout or production Auth/Analytics behavior was changed. Core did not rerun these files.

Additional pending D1 entry: [`tests/integration/promotion-check-ins.test.ts`](../../../tests/integration/promotion-check-ins.test.ts), **one authored case, unrun**. Original Engagement D1 remains three unrun cases; Core's expanded D1 remains 19 unrun cases. The Shanghai source distinguishes effective expired balance from persisted raw bucket components and checks the two original expiry instants independently. Existing rolling due−1/due unit assertions and Core's first/successor race source remain the rolling evidence; no duplicate case was added.

Engagement's remaining candidate patches are `engagement-onboarding-idempotency.patch`, `engagement-shanghai-d1.patch` and `engagement-evidence.patch` under its handoff directory. Parent owns application and real-adapter/global/browser execution. The earlier Engagement lint and Passkey patches are already in the candidate per its owner and must not be applied twice.
