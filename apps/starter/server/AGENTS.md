# Starter server input

Read [the local map](README.md) and [shared composition guidance](../../../packages/saas-server/src/composition/AGENTS.md).

This directory owns the starter application's final server inputs. `contracts.ts` selects the canonical shared registries without copying them. `action-context.ts` selects the existing native framework admission/request-effect factory for generated Actions; the generic Action adapter must not import the complete default application. `catalog.ts` and `catalog-content.ts` bundle only sibling application sources, delegating validation to native Billing constructors. Shared request/task service composition lives at `@xsaas/saas-server/composition/services.ts`; add an application adapter when an actual business caller needs that scope.

| Change | Preserve |
| --- | --- |
| Choose or extend operations | Keep one registration per operation surface and generate this application's outputs. Do not write a handwritten parallel route/provider registry. |
| Change commercial definitions | Follow [catalog governance](../../../docs/billing/catalog.md). Definitions, bindings and localized explanations are distinct application inputs; this adapter does not rewrite their values/history. |
| Add a business use case | Receive the narrow native capabilities it needs. Acquire the service scope inside the admitted request/trusted task, never at module initialization. |
| Select framework locale identity input | `request-locale.ts` reads the existing native current session's stored preference. Locale precedence, URL/cookie parsing and fallback remain in the shared framework locale pipeline; do not copy them here. |
| Change persistence | Follow [application DB guidance](../db/README.md); preserve the existing migration SQL, snapshots and journal. |

Shared packages use the build-selected `@xsaas/app/*` projection. They never import this concrete starter directory as a fallback. Run task-scoped verification and generation per root [AGENTS](../../../AGENTS.md#check-scope-and-ownership).
