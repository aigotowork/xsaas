# Repository commands

This directory owns command entrypoints and workflow orchestration. Reusable build plugins and engineering implementations live in [tools](../tools/README.md). Run commands from the repository root; [package.json](../package.json) owns their exact arguments.

| Area | Responsibility |
| --- | --- |
| [setup/](../packages/tooling/src/setup/README.md) | Project initialization, provider preparation and its local UI |
| [checks/](checks/README.md) | Unified check entries, Git scope, stage timing, deadlines and subprocess cleanup |
| [i18n/](../packages/tooling/src/i18n/README.md) | Message generation and translation review |
| [billing-catalog/](../packages/tooling/src/billing-catalog/README.md), Stripe and bindings commands | Commercial catalog/provider preparation |
| [promotion/](../packages/tooling/src/promotion/README.md) | Explicit sandbox acceptance workflows |
| [database/](../packages/tooling/src/database/README.md) | Drizzle migration generation and rebuild guards |
| [checks/docs/](checks/docs/README.md), [checks/governance/](checks/governance/README.md) | Local documentation links and engineering rules/structure checks |
| [utils/](../packages/tooling/src/utils/README.md) | Script support for environment/config parsing, metrics and integration shards |

Use [setup reference](../docs/setup.md), [testing](../docs/development/testing.md) and [check execution](checks/README.md) for effects and verification. Keep live credentials in private environment inputs. Task status and verification receipts belong in `.controller/`, outside the implementation consumed by routine commands.

## Top-level entrypoints

| Files | Responsibility |
| --- | --- |
| [build-api-clients.mjs](../packages/tooling/src/codegen/build-api-clients.mjs), [generate-api-clients.mjs](../packages/tooling/src/codegen/generate-api-clients.mjs), [generate-openapi.mjs](../packages/tooling/src/codegen/generate-openapi.mjs), [generate-server-actions.mjs](../packages/tooling/src/codegen/generate-server-actions.mjs), [pack-api-clients.mjs](../packages/tooling/src/codegen/pack-api-clients.mjs), [generate-logo-assets.mjs](../packages/tooling/src/commands/generate-logo-assets.mjs), [prepare-swagger-ui.mjs](../packages/tooling/src/commands/prepare-swagger-ui.mjs) | Canonical client, schema, asset and reference UI generation commands |
| [billing-bindings-check.ts](../packages/tooling/src/commands/billing-bindings-check.ts), [seo-check.ts](../packages/tooling/src/commands/seo-check.ts), [stripe-setup.mjs](../packages/tooling/src/commands/stripe-setup.mjs), [check-deploy-site-url.mjs](../packages/tooling/src/operations/check-deploy-site-url.mjs), [expose-public-github-variables.mjs](../packages/tooling/src/operations/expose-public-github-variables.mjs), [get-db-id.mjs](../packages/tooling/src/operations/get-db-id.mjs), [get-db-name.mjs](../packages/tooling/src/operations/get-db-name.mjs), [get-kv-id.mjs](../packages/tooling/src/operations/get-kv-id.mjs) | Standalone binding checks, deployment guard, workflow variable projection, setup command and Wrangler-config probes |
| [check-deployment-artifact.mjs](../packages/tooling/src/operations/check-deployment-artifact.mjs), [measure-ttfb.mjs](../packages/tooling/src/commands/measure-ttfb.mjs), [record-metrics.mjs](../packages/tooling/src/operations/record-metrics.mjs), [render-metrics-report.mjs](../packages/tooling/src/commands/render-metrics-report.mjs), [preview-emails.mjs](../packages/tooling/src/commands/preview-emails.mjs) | Local artifact checks ([populations and limits](../docs/runtime/worker-hot-path-and-bundle-size.md#inspect-the-deployment-artifact)), operational measurements, single-file offline reports ([renderer](../tools/metrics-report/README.md)) and previews |
| [run-integration-tests.mjs](../packages/tooling/src/operations/run-integration-tests.mjs) | Integration orchestration used by the root test command |
| [build-scenario-report.mjs](../packages/tooling/src/commands/build-scenario-report.mjs), [collect-scenario-telemetry.mjs](../packages/tooling/src/commands/collect-scenario-telemetry.mjs) | Sanitized local scenario reports and explicitly authorized readonly native collection; [scenario guide](../docs/runtime/scenario-observability.md) |
| [audit-trace-performance.mjs](../packages/tooling/src/commands/audit-trace-performance.mjs) | Local native telemetry performance acceptance with sanitized JSON and explicit scenario coverage; [usage](../docs/runtime/tracing.md#performance-acceptance) |
| [collect-scenario-telemetry.mjs](../packages/tooling/src/commands/collect-scenario-telemetry.mjs), [build-scenario-report.mjs](../packages/tooling/src/commands/build-scenario-report.mjs) | Explicit readonly native collection and sanitized scenario reports for the standalone viewer and Agents; [workflow](../docs/runtime/scenario-observability.md) |
| [billing-bindings-check.test.mjs](../packages/tooling/src/commands/billing-bindings-check.test.mjs), [expose-public-github-variables.test.mjs](../packages/tooling/src/operations/expose-public-github-variables.test.mjs), [measure-ttfb.test.mjs](../packages/tooling/src/commands/measure-ttfb.test.mjs), [seo-check.test.mjs](../packages/tooling/src/commands/seo-check.test.mjs), [stripe-setup.test.mjs](../packages/tooling/src/commands/stripe-setup.test.mjs) | Fast unit tests kept beside their command entrypoints |
| [e2e-environment.test.mjs](../packages/tooling/src/commands/e2e-environment.test.mjs) | Fast unit coverage for E2E setup; the unit config discovers it without starting browser global setup |

The root `package.json`, CI workflows, setup orchestration and maintained documentation call or describe these exact command paths. Keep entrypoints at this level while those paths remain the contract; keep script tests in the unit config's `scripts/**/*.test.mjs` scope. The root `package.json` owns command arguments and stays with the repository's other root configuration; `scripts/package.json` sets Node's module type for this subtree.
