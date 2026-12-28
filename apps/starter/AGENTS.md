# Starter application

Read [application ownership](../AGENTS.md), [the application README](README.md) and the relevant owner below. This application continues the original product: keep its public URLs, session/key identities, commercial revisions, provider bindings and complete database history.

| Change | Owner |
| --- | --- |
| Product identity, locales, capabilities or deployment input definitions | config/ and the owning shared domain's pure contracts |
| Public SSR/authentication/native protocols, Worker or SPA admission | [host](host/AGENTS.md) |
| Product SPA screens and navigation | client/ and [shared client](../../packages/saas-client/AGENTS.md) |
| Management SPA composition and features | [admin](admin/AGENTS.md) and [shared Admin](../../packages/saas-admin/AGENTS.md) |
| Internal business service use or commercial loading | [server](server/AGENTS.md) |
| Schema composition and persistent history | db/ and [migration rules](../../docs/data/migrations.md) |
| Published articles and product documentation | [content](content/README.md) |
| Generation, selected application or output paths | [canonical tooling](../../packages/tooling/src/application/context.mjs) |

Use `--app starter` through the canonical launcher; `@xsaas/app/*` then projects this application. Shared implementations stay in packages. Do not copy shared code into this app, hand edit generated consumers, or add page-local business forwarding Actions. Both Vite and production mount the same client/admin app exports.

Run task-scoped checks per root [AGENTS](../../AGENTS.md#check-scope-and-ownership) and keep source contracts and tests current.
