# Starter product composition

Read [README](README.md) and [the shared browser domain](../../../packages/saas-client/AGENTS.md). Own application composition here; keep reusable features in saas-client and business rules in their canonical server domains/contracts.

- `src/app.tsx` exports `StarterClientApp({locale,basename?})`; both `dev/main.tsx` and the host browser boundary import it. No business snapshots in mount props.
- `src/routes.tsx` owns the complete product route selection and `ownsProductPath`. Preserve locale-only basename and existing public paths.
- Production authentication/OAuth/public/admin entry admission belongs to the host. Development proxies native HTTP routes using the same browser origin; trusted development origins are a finite selected-app configuration.
- Manifests and target discovery belong to tooling. Generated clients belong to the controller/transport pipeline. Do not hand-edit either to mask a source contract mismatch.
- Run task-scoped checks per root [AGENTS](../../../AGENTS.md#check-scope-and-ownership).
