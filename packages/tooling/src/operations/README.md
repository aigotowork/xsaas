# Operational adapters

CI and supervised application commands use these thin adapters to inspect native outputs or expose selected configuration. Domain behavior and resource identities remain owned by the application and shared runtime.

| Entry | Responsibility |
| --- | --- |
| [check-deploy-site-url.mjs](check-deploy-site-url.mjs) | Validate selected deployment URL and zone inputs |
| [check-deployment-artifact.mjs](check-deployment-artifact.mjs) | Inspect a built no-bundle Worker and report budgets/growth without uploading it |
| [ci-matrix.mjs](ci-matrix.mjs) | Build dynamic GitHub Actions application matrices and detect docs-only PR changes |
| [release-command.mjs](release-command.mjs) | Plan an explicitly selected release, build a fresh production candidate, verify its identity, run that fixed candidate locally, and admit only reviewed D1 expansions |
| [release-output-plan.mjs](release-output-plan.mjs) | Parse the CLI and select the GitHub run mode, and validate the selected deployment branch policy |
| [release-plan.mjs](release-plan.mjs) | Assemble selected release identity and paths; target and storage inspections report ordered readiness problems |
| [release-artifact.mjs](release-artifact.mjs) | Bind the app, source commit, declaration, Wrangler configuration, migration history, Worker and assets into one fixed candidate |
| [release-runtime.mjs](release-runtime.mjs) | Run the sealed no-bundle Worker with disposable local D1/bindings and record startup, anonymous refusal, and foreign-origin refusal |
| [release-purge.mjs](release-purge.mjs) | Purge the CDN zone selected by the same release plan |
| [get-db-id.mjs](get-db-id.mjs), [get-db-name.mjs](get-db-name.mjs), [get-kv-id.mjs](get-kv-id.mjs) | Read native selected Wrangler resource identifiers |
| [expose-public-github-variables.mjs](expose-public-github-variables.mjs) | Project public/declared build variables into the CI environment |
| [record-metrics.mjs](record-metrics.mjs) | Append deploy, optional startup/TTFB and artifact measurements to selected app history |
| [run-integration-tests.mjs](run-integration-tests.mjs) | Launch bounded native Workers test shards with independent writable caches |

All app paths come from [application context](../application/README.md). Artifact population belongs to [build](../build/README.md); metrics/history and shards to [utils](../utils/README.md). Rendering/measurement commands are in [commands](../commands/README.md).

`release-command plan` reports problems for missing declarations, local-only resources, test mode, mismatched account/site inputs or unowned history. `--ready` rejects such plans. `build` clears selected Worker output and runs a fresh production build before sealing `apps/<id>/.build/release-candidate.json`. `verify` recomputes declaration, configuration, history, pointer and output digests after transport; process metadata cannot reclassify E2E bytes.

The CLI output writer and workflow analysis consume the same pure selection plan. Its app output proves explicit selection only; readiness still belongs to the effectful release plan. Analysis never imports the command entry or runs release planning to discover selection. Workflow inputs reach consumers through actual step outputs, job outputs and declared needs; another snapshot or an unresolved expression supplies no identity.

`runtime` verifies before and after consuming the sealed Wrangler output with `--local` and disposable `--persist-to` state. It retains `APP_TEST_MODE=false` while replacing local origin, secret and bindings. The private probe is selected by intersecting generated ingress with the generated native browser contract's auth policy. This bundler-source graph loads through Vite SSR, as in Actions generation: selected aliases and existing platform stubs, no application config file, env files, listeners, watchers, dependency discovery, generators or handlers. Each read owns its temporary cache/server and closes/removes both on success, failure or handled cancellation. Native Node remains the command entrypoint. Contract inspection never changes sealed bytes.

Command deadlines stop their group before reporting timeout. SIGINT/SIGTERM stop all owned groups, escalate after leader close or a grace period within the supervisor budget, and retain failed-run evidence. Normal completion shares idempotent cleanup. CI consumes runtime evidence before publish, using app-specific artifact/lock/variable-prefix/metrics targets. Example and Fieldnotes have no production release declaration. PR/push never deploy. Explicit main publishing also requires the existing app environment to allow only the main branch.
