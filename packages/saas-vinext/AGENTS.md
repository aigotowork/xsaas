# Vinext host adapters

This package owns framework request APIs, localized navigation, page/Action adapters and browser SPA mounting. Read the [application composition model](../../docs/development/application-composition/architecture.md) and [rendering/navigation rules](../../docs/runtime/rendering-and-navigation.md) before changing an execution boundary.

| Boundary | Source and invariant |
| --- | --- |
| Worker fetch and events | [src/worker.ts](src/worker.ts) is the reusable implementation; each application has a thin Worker entry and an explicit selected-app projection. Keep public/admin/OAuth/native protocols, header normalization and lazy request/event service loading intact. |
| Pure features in framework pages | [FrameworkNavigationProvider](src/components/framework-navigation-provider.tsx) adapts Next hooks to the client's navigation contract. Pure React packages must not import it. |
| Browser SPA loading | [AppMountLoading](src/components/app-mount-loading.tsx) supplies a localized status. Each app's client boundary imports its actual React app entry with SSR disabled; it never imports a standalone createRoot launcher. |
| Request metadata | [Cloudflare context](src/utils/cloudflare-context.ts) alone acquires framework headers; the platform codec remains in saas-cloudflare. |
| Mutable request/response headers | [request-transport](src/utils/request-transport.ts) preserves fresh auth cookies and native Set-Cookie attributes. Shared services use the server transport scope; HTTP requests do not import this framework fallback. |
| Authentication | [auth](src/utils/auth.ts) and [redirects](src/utils/auth-redirect.ts) preserve live session/admin checks. SPA admission is separate from per-operation authorization. |
| Native identity rules | Session lifecycle/identity and role permission implementations belong to [server identity](../saas-server/src/modules/identity/sessions/) and [team policy](../saas-server/src/modules/teams/policy/role-permissions.ts). Live membership lookup and request read deduplication belong to server composition/teams; framework consumers use those native entries directly. |
| Absolute localized URLs | The [i18n helper](../i18n/src/absolute-localized-url.ts) owns framework-neutral URL joining; [i18n-urls](src/utils/i18n-urls.ts) is a named facade for existing framework consumers. Metadata APIs remain here. |
| Browser tag transport | [google-tag](src/browser/google-tag.ts) owns the native browser implementation/types. Host facades and shared Storybook fixtures consume it without duplicating transport signatures. |

The sole root layout belongs to the selected application under `host/src/app/[locale]/layout.tsx` and retains `dynamic = "force-dynamic"`. Public SSR, metadata, auth and native routes stay in that host. Shared code may consume the explicit `@xsaas/app` projection; never import a named application's private paths or silently select starter. Actions and i18n are separately owned domains.
