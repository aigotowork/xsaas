# Starter production host

The host owns public SSR/SEO, authentication/native machine routes, the sole localized root layout, production SPA admission and Cloudflare configuration. Read the [shared host adapters](../../../packages/saas-vinext/AGENTS.md) and [platform adapters](../../../packages/saas-cloudflare/AGENTS.md). Client/admin business features live in their application entries and shared feature packages.

| Input or entry | Source of truth |
| --- | --- |
| Selected application, ports and paths | [tooling context](../../../packages/tooling/src/application/context.mjs), explicitly selected by the launcher; no cwd or root-app fallback |
| Vinext/Cloudflare build | [vite.config.ts](vite.config.ts), app-local env, `../public`, `../.build/host` outputs and `../.cache` state |
| Persistent deployment resources | [wrangler.jsonc](wrangler.jsonc); keep identities and migrations intact; migration history is `../db/migrations` |
| Worker protocol/event behavior | [worker-entrypoint.ts](worker-entrypoint.ts) binds the reusable [Worker](../../../packages/saas-vinext/src/worker.ts) |
| Root document | [locale layout](src/app/[locale]/layout.tsx) and [root shell](src/app/[locale]/_components/runtime/root-shell.tsx) |
| Product/admin mounts | [runtime boundaries](src/app/[locale]/_components/runtime/); same React app source as standalone Vite, locale props only, real admission before mounting |

Preserve default/non-default locale URLs and native route handlers, including the database Studio query protocol. A static page shadows a catchall: remove it only once the feature owner confirms complete SPA ownership. Run task-scoped checks per root [AGENTS](../../../AGENTS.md#check-scope-and-ownership); report any unverified wider impact.
