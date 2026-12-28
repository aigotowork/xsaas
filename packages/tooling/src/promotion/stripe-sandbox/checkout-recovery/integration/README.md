# Original Checkout recovery execution

Use this entry to exercise one actual Stripe Sandbox create-result loss, followed by the production staff inspection/recovery UI and same-command replay after its successful reply is lost. It makes no payment.

Run from the SOURCE checkout with an explicit application, pointing to a fresh external `/tmp` project containing the same application and the native Checkout fixture support:

```sh
PROMOTION_STRIPE_SANDBOX_OPT_IN=1 node packages/tooling/src/application/command.mjs --app starter stripe:checkout-recovery \
  --project-dir /tmp/checkout-recovery-isolated \
  --run-id checkout-recovery-01 \
  --credentials-file /absolute/path/to/existing-sandbox.env \
  --base-url http://127.0.0.1:18932
```

The credentials file supplies the existing `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `STRIPE_WEBHOOK_SECRET`. Only test keys are accepted. The account is fixed to `acct_1QS3M1LcluBJMvIO`, API `2026-08-26.dahlia`, existing one-time USD500minor Price `price_1UVy11LcluBJMvIOVMdPKP6v`. Use the installed repository SDK22.6.2. No new provider fixture, payment, webhook listener, scheduler, refund or renewal runner is invoked. `--help` works without opt-in, credentials or network.

Native Checkout admission requires the configured webhook secret even though this scenario makes no payment and receives no webhook. The runner validates that existing secret before creating outputs, pins the verified test account/mode, and uses the same provider environment in both builds and previews. It does not weaken the production readiness predicate or manufacture a signing secret. The unpaid scenario provides no webhook-delivery evidence.

The project and port must be exclusively owned and idle. Bootstrap runs normal E2E global setup, resets/migrates/seeds local D1 and builds the ordinary preview. Its case refuses campaigns before provisioning account fixtures through native sign-in/personal-workspace creation, retaining exact IDs/emails and empty buyer state. It stops before binding authority. The second build changes only the wrapper/config, preserving the same application `.cache/e2e/wrangler-state`; journey and native-only modes use `globalSetup: []`. Neither case is discovered by ordinary `**/*.test.ts`.

| Source | Consumer boundary |
| --- | --- |
| `run.ts`, `phase-plan.mjs` / `phase-plan.d.mts` | Source/target share a pure plan and explicit typed inputs/results; physical producer, cwd and application stay distinct |
| `phase.ts` | Target `test:checkout-recovery:bootstrap` / `test:checkout-recovery:journey` require `--source-root`, opt-in, canonical isolation and the original private runtime/run receipts before Vitest |
| `bootstrap.config.ts`, `journey.config.ts` | Target-owned exact cases; bootstrap requires fresh state, journey requires the same bootstrap identities and target host authority |
| `lifecycle.ts`, `fixture.ts`, adjacent tests | Original effect order, ownership, retained failures and exact cleanup |

The runner uses target commands and target loader. Cleanup/reread reuse journey's native modes; no stage resets the source. Root aliases explicitly retain Starter's capability; other apps need their own cases. Analysis credits source runner/catalog separately from each snapshot's local stage configs; external paths, copied bytes or another snapshot's app context supply no local usage. Missing target loader/config refuses.

The runner submits `prepare` once. A lost transport permits only a `read` under that same authority, run and buyer key. Every observed setup result, including unknown with a Session, is retained before branching. Only `ready/original_unlinked` can start the staff journey. That case signs staff in separately, checks the actual live staff identity, and passes it to `runOriginalCheckoutRecoveryJourney` with `loseSuccessfulReply: true`. The saved staff recovery command key is distinct from the buyer key. Existing native/UI assertions require the original pair, exact command/audit and no money/facts/assets.

Final stdout retains status, artifacts, primary and separate cleanup failures. Exit0 requires journey and cleanup success; nonzero never proves Session absence. `run.ts` owns exact receipt/log paths, including bootstrap process ownership, original setup, staff journey, cleanup and reread. Startup reports bounded codes; setup and staff command identities stay separate.

Cleanup occurs while the wrapper preview remains available. It first tries the same native cleanup envelope, then, if necessary, the ownership-verifying standalone native helper with the retained original descriptor. Cleanup/re-read reuse the same dedicated no-setup Vitest config in native-only modes; they do not open a browser. This uses the repository's existing TS/alias loader for native helpers; the Node entry itself remains directly runnable. The last provider observation is exact `sessions.retrieve(original.sessionId)` plus native ownership verification, and requires expired/unpaid for this no-payment scenario. It is a GET, not another cleanup write. Customer remains untouched. No global scan or replacement key is allowed; unknown without an observed Session remains unknown.

Owned process groups stop and the listener is checked before exact wrapper/config/cache/build/private outputs are removed. Sanitized prepare, bootstrap identities, logs, receipts and the same D1 remain. Bootstrap cleanup targets only its marked process. Ownership drift or symlinks refuse deletion. Retain primary and cleanup failures; review partial/interrupted runs before another invocation, never hide uncertainty with a new key.

Unit/type/lint and input-planning controls do not establish real Stripe, Worker, D1, build or browser acceptance. Central integration owns those checks and any separately authorized serialized real run; input discovery runs none of them.
