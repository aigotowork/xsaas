# Cross-workspace verification

Read [the directory map](README.md) and [check ownership](../AGENTS.md#check-scope-and-ownership). Run the checks for the files and scenarios you changed, and leave the full integration matrix to the integration owner or CI.

| Change | Source of truth / boundary |
| --- | --- |
| Application selection, paths or aliases | [Native context](../packages/tooling/src/application/context.mjs); explicit app, no fallback or second registry |
| Unit discovery | [Check adapter](../scripts/checks/application.mjs) and [native config](../vitest.unit.config.ts); keep all Starter shared gates |
| Minimal consumer | [Example tests](../apps/example/tests/README.md), [unit config](../vitest.application.config.ts), [integration config](../vitest.application-integration.config.ts); cover selected real capabilities, reject empty discovery |
| Browser dependency direction | [Shared role predicate](../tools/lint/oxlint/architecture/workspace-policy.mjs) and [actual closure](unit/browser-graph.mjs); preserve pure schemas/policy/value entrypoints and erased types |
| Protocol or persistence behavior | [Real integration environment](integration/README.md); retain D1 migration setup, co-bound KV/OAUTH_KV and native admission |
| Built user journey | [Shared lifecycle](e2e/README.md) plus `apps/<app>/tests/e2e/`; do not replace the real Worker or lower browser budgets |
| Reusable test dependency | [Canonical fixtures](fixtures/README.md); app adapters only reexport shared implementations |

`@xsaas/app/*` is the selected application projection described by [architecture governance](../docs/engineering-governance/architecture.md), not permission to import host/server implementation into browser code. Concrete application imports stay outside shared runtime packages. Test fixtures may construct disposable app graphs; production policy still applies to actual entry closures.

Keep exact run scope, failures and unexecuted gates in the owning Task. A successful static inventory, generated source or authored test is not runtime evidence. Preserve SQL/snapshots and original semantic assertions; derive product expectations from selected inputs rather than Starter branding.
