# Existing Stripe Sandbox Acceptance

> [文档地图](../../README.md) · [领域入口](README.md)

This source prepares two serialized native first-purchase runs against the already existing Stripe test account and the sole existing isolated project at `/tmp/xsaas-promotion-acceptance-20261101`. Parent `nonovi` coordinates; `zulupe` serializes provider/browser execution. The commands below are handoff instructions; they were not executed during source preparation.

Current multi-application entry: `pnpm app --app <id> stripe:sandbox` followed by the same explicit Sandbox arguments. The current [runner contract](../../../packages/tooling/src/promotion/stripe-sandbox/README.md) requires application selection before loading its native children. The dated handoff commands below retain their original captured form; they do not supply current application context or authorize another provider run.

## Read-only Preflight

On 2026-11-01, SDK reads confirmed test account `acct_1QS3M1LcluBJMvIO`, active test Prices, and no matching account/test Price binding in `apps/starter/catalog-bindings/stripe.json`:

| Case | Stripe Product | Price | Amount | Native binding |
| --- | --- | --- | --- | --- |
| One-time | `prod_VX25dYc6nycsSt` (`100 credits (sandbox)`) | `price_1UVy11LcluBJMvIOVMdPKP6v` | USD 500 minor units, one-time | Unbound |
| Subscription | `prod_example_extra_seat` (`Extra seat`) | `price_example_extra_seat_monthly` | USD 500 minor units, monthly, interval count 1 | Unbound |

The one-time Price is one of two active duplicate Prices on the same Stripe Product; the other remains unbound too. The runner re-verifies account, test mode, Price/Product activity and terms. The isolated fixture refuses a Price already bound to another native product. These reads establish candidate inputs only; they are not payment acceptance evidence. Recheck the selected Prices immediately before the parent run.

Each fixture overlays one immutable product definition, release, sale and provider binding in the existing isolated project. Both use `credits-500-entitlements@1`; the subscription definition has no trial and quantity is fixed to one. Fixture cleanup removes only the exact marked overlay before the next serialized run. The one-time campaign's 500-minor-unit Price and 12.5% discount stay unchanged; retain any difference between the native quote and Stripe's observed rounding.

## Generated Manifests

Both `browser-input.json` files use API version `2026-08-26.dahlia`, account `acct_1QS3M1LcluBJMvIO`, and mode `test`. The exact `product` fields are:

| Run ID | Product reference | Kind | Stripe Product / Price | Amount | Interval |
| --- | --- | --- | --- | --- | --- |
| `one-time-native-20261101` | `promotion-sandbox-one-time-native-20261101-one-time@1` | `one_time` | `prod_VX25dYc6nycsSt` / `price_1UVy11LcluBJMvIOVMdPKP6v` | `500 usd` | `null` |
| `subscription-native-20261101` | `promotion-sandbox-subscription-native-20261101-subscription@1` | `subscription` | `prod_example_extra_seat` / `price_example_extra_seat_monthly` | `500 usd` | `month` |

The envelope fields are `runId`, `accountId`, `mode`, `apiVersion` and `product`; `product` contains `id`, `revision`, `kind`, `productId`, `priceId`, `amountMinor`, `currency` and `interval`. These are generated from the provider Price read and the selected command arguments, then verified against the native Catalog overlay before the browser run.

## Serialized Run

Run from the repository root after the parent has assembled the reviewed candidate source, and only during `zulupe`'s serialized window. Both commands target the same existing isolated candidate; finish the first command and its exact overlay cleanup before starting the second. The runner reads only `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` from the repository `.env`; it never prints their values. It creates a mode-0600 temporary runtime file, starts a test-only Stripe CLI listener, runs only `tests/e2e/promotion-sandbox.test.ts`, writes sanitized evidence, then removes the runtime file.

```sh
set -eu
CANDIDATE="/tmp/xsaas-promotion-acceptance-20261101"

PROMOTION_STRIPE_SANDBOX_OPT_IN=1 node packages/tooling/src/promotion/stripe-sandbox/run.mjs \
  --project-dir "$CANDIDATE" \
  --run-id one-time-native-20261101 \
  --kind one_time \
  --account-id acct_1QS3M1LcluBJMvIO \
  --price-id price_1UVy11LcluBJMvIOVMdPKP6v \
  --credentials-file .env

PROMOTION_STRIPE_SANDBOX_OPT_IN=1 node packages/tooling/src/promotion/stripe-sandbox/run.mjs \
  --project-dir "$CANDIDATE" \
  --run-id subscription-native-20261101 \
  --kind subscription \
  --account-id acct_1QS3M1LcluBJMvIO \
  --price-id price_example_extra_seat_monthly \
  --credentials-file .env
```

The run IDs must be unique for a retry. A nonzero exit means some acceptance step failed or needs review; it does not establish that no provider/local effects occurred. Keep the printed evidence directory. The run's provider cleanup is limited to expiring its observed, same-run unpaid Checkout Session or canceling the verified subscription attached to that same paid Session. It does not refund one-time payments. A cleanup failure is retained alongside the original run error.

The runner has no config file. Its exact inputs are:

| Input | Type / constraint | Default / source |
| --- | --- | --- |
| `--project-dir DIR` | Existing isolated project under the system temp root | Required; use `/tmp/xsaas-promotion-acceptance-20261101` |
| `--run-id ID` | Lowercase letters, digits and dashes; starts with a letter or digit; at most 41 characters | Required; choose a new value for each retry |
| `--kind KIND` | `one_time` or `subscription` | Required |
| `--account-id acct_ID` | Explicit Stripe account ID; rechecked against authenticated test account | Required |
| `--price-id price_ID` | Explicit active Price ID; rechecked for account, mode and fixture terms | Required |
| `--credentials-file FILE` | Repository-root-relative `.env` containing `sk_test_` and `pk_test_` entries | Required; only these two keys are read |
| `PROMOTION_STRIPE_SANDBOX_OPT_IN` | Must equal `1` | Required environment variable |
| `E2E_BASE_URL` | HTTP loopback URL only | Optional; defaults to `http://127.0.0.1:18882` |

`--help` is credential-free and performs no provider or local application work. The runner prints sanitized child output and the evidence directory; stable failure codes go to stderr and failures exit nonzero. It does not overwrite existing artifact paths.

## Evidence Matrix

| Evidence | Artifact / source | Acceptance claim | Boundary |
| --- | --- | --- | --- |
| Selected provider scope | `browser-input.json`; final read-only Stripe checks in `provider-events.verified.json` | Exact account, test mode, API version, active Product/Price, amount, currency and interval | A preflight read alone does not prove a purchase |
| Native resource lifecycle | `browser-receipt.json` | Coupon and PromotionCode operation IDs, stable request/idempotency keys, provider IDs, and original native purchase/session identity | Does not prove payment or webhook fulfillment |
| Hosted Checkout payment | `browser-receipt.json.payment.json` | Original Session, PaymentIntent or first Invoice identity; provider/native gross, discount, tax, total and cash; expected quote and actual discount delta | One-time `500` minor units at `12.5%` can expose a half-minor rounding difference; preserve both values and the delta |
| Listener delivery | `stripe-listener.evidence.json` and `provider-events.verified.json` | Exact original `evt_` received, exact-event forwarding status, local webhook path and successful HTTP response | A forward without its own explicit event ID stays `eventId: null`; it cannot prove delivery for the payment event |
| Provider event identity | `provider-events.verified.json` | Retrieved original event IDs/types match the same test account, Checkout Session and related PaymentIntent or first Invoice | No synthetic `stripe trigger` event is accepted as purchase evidence |
| Native local payment and assets | `event-evidence.json` and `provider-events.verified.json` | Original event ID in the local payment fact plus purchase source, fulfillment and grant identities; paid-coverage credit state is linked to the same purchase | Does not cover referral rewards, refunds, disputes or reversals |
| Provider resource cleanup | `provider-cleanup.receipt.json` | Same-run Session expiration or verified same-Session subscription cancellation, or a recorded no-write outcome | A paid one-time Session is intentionally left paid; inspect its evidence before any manual action |

All artifact files containing run/customer/provider evidence are private files in a mode-0700 temporary directory. The webhook signing secret is captured from Stripe CLI output into process memory and the mode-0600 temporary runtime file; it is removed with that file and is not retained in an evidence artifact. Listener records keep event types/IDs and HTTP statuses, not raw payloads.

## Scope Status

No Checkout Session, Coupon, PromotionCode, subscription, test clock, webhook listener, build, browser test or candidate file was created or changed during source preparation. Only read-only Stripe account/Price/Product calls were made during source preparation. Parent execution attempts are recorded below; neither native first purchase has completed.

Subscription first-invoice collection is in the two-case scope. Renewal, test-clock advancement, retries after renewal failure, referral/rebate awards, refunds, disputes and reversals remain unexecuted and are not implied by a passing first-purchase run. Browser submission, the original provider event, local D1 payment fact and entitlement/source chain must all be present for each mode before that mode is accepted.

## Parent execution attempts

The first one-time attempt (`one-time-native-20261101`) stopped before listener readiness, so no browser resource creation or payment ran. `stripe-sandbox-one-time-1.log` records the failure. A sanitized exact CLI probe established that installed Stripe CLI 1.55.3 requires an explicit `--events`, `--all-snapshot` or `--all-thin` selection even with `--events-from @self`. The parent added `--all-snapshot`, retaining test credentials and the own-account filter; scoped type-aware lint passed. `stripe-listener-startup-diagnostic.json` contains only sanitized diagnostics. The attempt cleanup receipt is `no_observed_session`; its local Catalog marker and temporary runtime file were removed. Retrying requires a new run ID. This is startup repair evidence, not payment acceptance.


The second one-time attempt (`one-time-native-r2-20261101`) reached listener readiness but exited 1 before any Coupon, PromotionCode, Checkout Session or payment was created. `stripe-sandbox-one-time-2.log` records a 14.303s browser failure in `selectPromotionOption`: its `Kind` combobox locator in the `New campaign` dialog timed out after 5000ms. The parent reports isolated D1 preparation of 32.3s and a 153.5s build; these setup stages do not establish payment acceptance. The helper repair belongs to the surfaces owner.

Retained artifacts are in `/var/folders/yp/4wpv16ds18nb43fth2cbzl5h0000gn/T/promotion-stripe-sandbox-one-time-native-r2-20261101-zsXhMc`:

| Artifact | Actual recorded result |
| --- | --- |
| `browser-receipt.json.progress.json` | `resources: []`, `paymentEvidence: "not_collected"`, `cleanup: "owned_cleanup_complete"` |
| `stripe-listener.evidence.json` | `ready: true`, no original events and no forwarding records |
| `provider-cleanup.receipt.json` | `action: "no_observed_session"`, `completed: true`; no remote Session cleanup was needed |
| Runtime and payment artifacts | `runtime.env` was removed; final browser receipt and payment receipt are absent. Parent confirmed the isolated Catalog marker was removed. |

Both native first purchases remain unexecuted through payment/fulfillment. Actual subscription renewal/test-clock advancement, refund, referral rebate and reversal journeys remain unexecuted. The ready listener, local setup/build and successful owned cleanup do not establish resource lifecycle, signed payment delivery, monetary facts or entitlement acceptance.

Parent40373 later default D1 result: `integration-6-default.log` exited0 with85files/905passed/2conditional skips/0fail in427.22s under the actual default5×3 layout. Both retained cold-start failures were resolved by real API imports at module setup, without timeout/assertion changes. This internal D1 result does not turn r2 into a resource/payment pass; both native first purchases and actual renewal/refund/rebate remain unexecuted at this checkpoint.
