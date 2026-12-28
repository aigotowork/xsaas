# Application business composition

This app preserves its public publication view and owns private workspace saved articles. Business services execute in process through narrow native capabilities; browser transport derives from one canonical contract graph. Native password/session identity and Team reads/selection are selected in source. Both applications have received generation, compilation and scoped runtime verification; exact coverage and remaining delivery conditions belong to [central acceptance](../../../.controller/application-composition/xsaasr-1/overview.md).

| File | Responsibility |
| --- | --- |
| [content.ts](content.ts) | Bind compiled authored files to shared ContentService; CMS, code/blog page-fact contributors and private reads are unselected |
| [library.ts](library.ts) | Project published docs into article results using an injected read capability and clock |
| [library](library/README.md) | Workspace saved article rules, independent member/staff authority and repository contract |
| [repo](repo/README.md) | App-table persistence with workspace predicates, uniqueness and CAS |
| [composition.ts](composition.ts) | Create a fresh native service scope for an operation |
| [workspace-composition.ts](workspace-composition.ts) | Bind real Team/Content/identity and app repo inside admitted member/staff invocations |
| [action-context.ts](action-context.ts) | Bind native headers/cookies, trusted IP, locale and selected cookie/verified/live-admin guards to framework Actions |
| [request-locale.ts](request-locale.ts) | Read the real stored signed-in locale through the canonical identity reader |
| [auth.ts](auth.ts), [billing.ts](billing.ts) | Select real native password/session capabilities and explicitly absent Billing |
| [contracts.ts](contracts.ts) | Register selected public/member/staff native declarations and context factories once |
| [operations.ts](operations.ts), [workspace-operations.ts](workspace-operations.ts) | Bind native contracts directly to their injected business capabilities |
| [http.ts](http.ts) | Compose native public HTTP/RPC mounts, admission and Problem responses |
| [package.json](package.json), [tsconfig.json](tsconfig.json) | Workspace dependencies and selected compilation |

Generated projections live in app-local `generated/`; [Product](../client/README.md) and [staff Admin](../admin/README.md) consume them. The [Host](../host/README.md) selects this HTTP graph explicitly. Regenerate projections when their selected contract inputs change; source authors do not edit them. Tests and their actual prerequisites are documented in [tests](../tests/README.md).

The library use case receives only `listCollection`; the article host and selected native tests additionally use `readByPath` and file body tokens. Optional `ContentDependencies.pageFacts` belongs to applications that select additional code/blog page families. Example omits that contribution and keeps native publication, draft exclusion, route validation and source-failure behavior.

Generated Actions select `createActionOperationContext` independently from business service composition. The adapter supplies native request/response facts and selected cookie/verified/live-admin guards to shared policy enforcement; public publication admission remains explicitly anonymous. New private library operations are browser HTTP only. `http.ts` mounts native auth and generated private transports with the current-header cookie reader and independent live-admin capability. Member composition installs the canonical caller-visible Team subgroup without invitations, subscriptions or their effects. Staff checks use native live authority, never a caller role claim.

`readStoredLocale` uses the same current identity and stored preference as native locale writes. Shared locale resolution still owns request-header/cookie/preference/Accept-Language ordering; this port does not copy that policy. The Host wraps the complete Vinext invocation in `runWithFrameworkRequest`; HTTP operations retain their own shared invocation/header lifetime.

Selection includes type-only and dynamic dependencies. Current session/workspace selection uses the native read/selection factory without full bearer-cache lifecycle; locale uses `AccountProfile` and identity-only access contracts; password operations map only installed password/session failures. Full Starter lifecycle, registration/proof feedback and post-commit effects remain separate real consumers. Shared storage/protocol declarations may remain reachable without installing their service producers. The [capability-closure regression](../tests/unit/capability-closure.test.ts) checks the actual selected compiler inputs with Starter as a positive control; strict compiler and real native journeys are separate receiving gates.
