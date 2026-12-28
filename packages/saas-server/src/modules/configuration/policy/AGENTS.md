# Pure configuration policy

Read [the policy map](README.md). These files own reusable configuration meaning; app inputs and I/O stay outside.

Import canonical DTOs from `@xsaas/saas-server/contracts/configuration.ts` and product-neutral constants from `contracts/policy.ts`. Do not import `@xsaas/app`, application manifests, environment globals, server-only, Next or Worker bindings. `resolveConfig` accepts explicit scalar inputs; definitions/defaults remain shared and complete. Public projection must select explicit fields and use the supplied effective feature snapshot.

Preserve provider configured/enabled distinctions, fail-closed switches, separate lifecycle/new-checkout readiness, diagnostic secret exclusion and one feature selector. Origin helpers accept configured values only; request headers never grow trust. Existing app configuration tests exercise these canonical reexports; run task-scoped checks per root [AGENTS](../../../../../../AGENTS.md#check-scope-and-ownership).
