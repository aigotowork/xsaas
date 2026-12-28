# HTTP API ownership

The Worker delegates `/api/*` to [gateway.ts](gateway.ts). Native oRPC contracts and procedures drive public/admin REST and private cookie HTTP; domain services retain business rules. Read [AGENTS.md](AGENTS.md) before changing admission or transport behavior.

| Responsibility | Source |
| --- | --- |
| Public REST, OpenAPI, SDK, CLI and selected MCP tools | [Public contract domains](../../contracts/public/index.ts), [route bindings](routes/README.md) |
| Admin bearer HTTP with independent scope/discovery | [Admin contract domains](../../contracts/admin/index.ts), [admin app](admin/README.md) |
| Private bootstrap/inspector and native browser procedures | [Browser contract domains](../../contracts/browser/index.ts), [browser bindings](browser/README.md) |
| HTTP admission, native decoding and failure adaptation | [Runtime](runtime/README.md), [middleware](middleware/README.md) |
| Public discovery options and generated document bytes | [OpenAPI](openapi/README.md); admin discovery stays in [admin](admin/README.md) |
| Binary resources and provider delivery | [Resources](resources/README.md), [webhooks](webhooks/README.md) |

The selected application's `server/contracts.ts` graph generates `generated/http` mounts, `generated/composition` providers, `generated/browser` clients and retained `generated/actions`. Shared runtime imports these through `@xsaas/app/generated/*`; generators consume each domain's pure `contractSource`. Do not add a second endpoint registry or edit generated files.

The generated ingress table tags native browser HTTP and cookie RPC routes. The gateway preserves that table's method/path order and lazily acquires each transport graph independently through required `loadBrowserApi` and `loadBrowserRpcApi` callbacks. Failed acquisition can retry without invalidating the other graph. These caches retain transport graphs, never request contexts or provider results; providers still run only after admission inside the invocation.

Public operations normally use `/api/v1`; explicit search/feedback paths and existing bootstrap/inspector addresses stay unchanged. Cookie RPC uses `POST /api/browser/operations/<operationId>` and preserves native Date, Map, Set, undefined and file values through oRPC serialization. Private addresses stay out of public/admin OpenAPI, SDK, CLI and MCP. The [browser client](../../../../saas-client/src/runtime/browser-http-client.ts) provides raw typed calls and an Action-compatible envelope for SPA hooks.

Cookie RPC rejects bearer headers and checks origin/body policy before enforcing session, verification, live-admin, capability and quota. Native browser REST retains identity admission before HTTP policy, so an unauthenticated inspector request refuses before body reads; bearer headers are still rejected after cookie admission. Both paths finish policy checks before providers and native input decoding. Request scopes cover both providers and procedure execution. Native response schemas validate where declared; `type<T>()` supplies static typing only. Failures use value-free problem responses, no-store and quota headers.

Better Auth, OAuth protocol endpoints, Stripe raw-body webhooks, image/content resources and email downloads retain their native adapters. Payment returns do not establish payment success. Framework navigation-cache completion belongs to Vinext Actions; domain KV/CDN invalidation still executes over HTTP.

See [API internals](../../../../../docs/api/internals.md) and [extension](../../../../../docs/api/extending.md) for protocol ownership and operation additions.
