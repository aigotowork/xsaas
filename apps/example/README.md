---
scope: Lumen Library consumer application
status: active
owner: example
related: ["../../packages/tooling/src/application/README.md", "../../docs/development/application-composition/architecture.md"]
---

# Lumen Library

Lumen owns a workspace library of saved published articles and notes, alongside its anonymous authored publication. It combines an owned schema/repository, native password/session identity, Team/Content capabilities and member/staff screens. Runtime acceptance is tracked in [central verification](../../.controller/application-composition/xsaasr-1/central-verification.md#selected-application-receiving-2026-11-10).

Server use cases call narrow shared capabilities in process; browsers use generated HTTP/RPC projections of the selected native contracts.

| Entry | Behavior |
| --- | --- |
| `/` | Server-rendered publication list from the same business use case |
| `/docs/field-notes` | Real published article from this app's file source |
| `/library/preview` | Anonymous publication list through the preserved public operation |
| `/admin/publications` | Exact legacy public address redirects to `/library/preview` before staff admission |
| `/sign-in` | Selected native password/session login; no registration, email recovery or external provider installation |
| `/dashboard/*` | Member library in ProductApp, with selected workspace, saved article/notes, CAS editing and deletion |
| `/admin/*` | Genuine AdminApp with independent live staff authorization and workspace library management |
| `/api/v1/articles` | Native typed public GET operation, including observation time |
| `/api/browser/operations/listExampleArticles` | Native browser RPC projection preserving Date values and the Action envelope |

Members use live Team visibility, including guest collaboration; staff authorization is independent. The [domain](server/library/README.md) owns content withdrawal, CAS and uncertain-write recovery rules.

## Run the selected app

The following selected-app commands are the normal development entry after shared integration and preparation:

```sh
node packages/tooling/src/application/command.mjs --app example generate
node packages/tooling/src/application/command.mjs --app example cf-typegen
node packages/tooling/src/application/command.mjs --app example dev
```

The host uses port 4410. Standalone client and Admin entries use 4411 and 4412 and proxy API/docs requests to the host:

```sh
node packages/tooling/src/application/command.mjs --app example dev:client
node packages/tooling/src/application/command.mjs --app example dev:admin
```

Production host pages and standalone dev entrypoints import identical app components. Vinext compiles the production host/client boundary together. The app does not maintain a second production SPA loader.

## Composition and inputs

| Source | Responsibility |
| --- | --- |
| [contracts](contracts/README.md), [server/contracts.ts](server/contracts.ts) | Pure public/member/staff declarations and the single native selected registration |
| [server](server/README.md) | Public projection, owned workspace domain/repo and invocation composition |
| [server/content.ts](server/content.ts) | Native content service binding to this app's compiled publication files |
| [server/http.ts](server/http.ts) | Generated public/private mounting, native auth and shared live cookie/staff admission |
| [client/src/app.tsx](client/src/app.tsx), [admin/src/app.tsx](admin/src/app.tsx) | Reused browser contributions, independent of Next runtime |
| [host](host/README.md) | Native Vinext/Worker adapters and app-local Cloudflare configuration |
| [config](config/README.md), [messages](messages/README.md), [content](content/README.md) | Independent identity, one English locale, UI copy and authored publication facts |
| [db](db/README.md), [clients](clients/README.md) | Explicit base schema/history inputs and generated API consumers |

Configuration validation/diagnostics reuse the shared canonical engine. CMS, Billing, registration, external sign-in, email and analytics are uninstalled. Password sessions, Team selection/bootstrap, stored locale and staff Admin use real shared implementations. Both HTTP and internal native APIs reject unselected auth capabilities; no success-shaped producer substitutes for them. Example selects unique session/hint cookies, its own secret binding and finite trusted origins. Configure a distinct AUTH_SECRET of at least 32 characters before preparation; there is no default production secret.

Outputs live under `.build/{host,client,admin}`, tool state under `.cache`. Development D1 uses `.cache/cloudflare`; E2E uses `.cache/e2e/wrangler-state`. Wrangler declares local-only identities and no production routes. [Database inputs](db/README.md) own the independent history, generated library increment and migration guidance.

## Verification

The [owned tests](tests/README.md) declare policy, real D1, native HTTP/internal auth refusal, cookie/live authorization, committed-response recovery, draft history and member/staff journeys. Actual results and remaining browser/packaging gates belong to central verification. Existing shared consumer checks retain application/resource/output and entry-boundary assertions. Starter retains its full shared/application matrix.

Run generation and checks with the selected-app commands and the check scope in root [AGENTS](../../AGENTS.md#check-scope-and-ownership); source presence alone does not establish a passed build or browser journey.
