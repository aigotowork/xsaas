# Starter configuration composition

Read [the configuration map](README.md) and [locale input](i18n/config.ts).

| Responsibility | Owner |
| --- | --- |
| Brand, origins, key branding, source capabilities and product routes | This app's constants/config and package manifest |
| Protocol/resource/auth limits | `@xsaas/saas-server/contracts/policy.ts`; application constants re-export the canonical source |
| Configuration DTOs and core feature identities | `@xsaas/saas-server/contracts/configuration.ts` |
| Scalar validation, readiness, public projection and feature selection | [shared configuration policy](../../../packages/saas-server/src/modules/configuration/policy/README.md); app files re-export, never copy |
| Worker/build/process input precedence and live D1 override reads | App adapters `source.ts`, `server.ts`, `features/runtime.ts` and `features/store.ts` |
| Locale facts and actual provider supply | `i18n/config.ts`, `i18n/client-scopes.ts`; runtime rules belong to `@xsaas/i18n` |

Browser consumers use explicit public DTOs, locale inputs and pure capability declarations. Never import `source.ts`, `server.ts`, `flags.ts` or feature runtime/store into a browser graph. Operational reads fail when storage fails; do not restore enabled defaults. Billing lifecycle readiness stays independent of the new-checkout switch. The auth origin adapter trusts only configured origins plus same-host loopback manifest ports in development.

Catalog rule revisions, provider bindings and commercial explanation files are app-owned adjacent sources; changing filesystem paths never permits changing published values or forgetting historical Git paths. Run task-scoped generation and checks per root [AGENTS](../../../AGENTS.md#check-scope-and-ownership).
