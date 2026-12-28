# Application composition

Selects concrete adapters for Worker, HTTP, API and service entrypoints. Native rules and service contracts live under [modules](../modules/AGENTS.md); pure operation declarations live under `../contracts`. Read [local guidance](AGENTS.md) before changing providers or request lifetimes. Native services receive their required capabilities; this layer owns their concrete selection.

Public and admin application factories build separate API graphs and lazy MCP adapters that share their API instance. Per-operation providers resolve request capabilities after admission, so an isolate-level transport graph does not retain a request database, session or principal. The HTTP composition receives the existing public API and adds the gateway's browser, webhook and bearer-delegation handlers.

```mermaid
flowchart LR
  Entry[Worker, page or action] --> App[Application composition]
  App --> Transport[API, MCP or HTTP transport]
  Transport --> Handler[Contract-bound handler]
  Handler --> Provider[Invocation-scoped provider]
  Provider --> Service[Domain service]
```

## Entry points

| Path | Responsibility |
| --- | --- |
| [public.ts](public.ts), [admin.ts](admin.ts) | Build separate public and staff API/MCP graphs and supply typed capabilities. |
| [http.ts](http.ts) | Mount the existing public API in the HTTP gateway with native browser and webhook handlers. |
| [services.ts](services.ts) | Compose named account, team, billing and notification capabilities for application business code, with lazy acquisition per request/task. |
| [http-operation.ts](http-operation.ts), [browser-bootstrap.ts](browser-bootstrap.ts) | Provide request-scoped HTTP and browser bootstrap capabilities. |
| `@xsaas/app/generated/composition/*` | Bind the selected application's registered public/admin/browser HTTP and cookie RPC providers. These are generator outputs, not independent registries. |

`publicContractDomains`, `adminContractDomains` and `browserContractDomains` are the single registration roots for their respective surfaces. They select contract routers and typed context providers; generated bindings derive from those declarations. Public and admin keep separate scopes and documents. Browser operations remain private and do not enter public/admin discovery. Provider creation happens inside the admitted operation; no second Action registry or handwritten route list is needed.

`../runtime/http/routes` and `../runtime/http/admin/routes` bind public/admin contracts to domain calls. `../runtime/http/browser/operations` binds private browser contracts for generated Actions and cookie HTTP RPC. These handlers map inputs and results; application factories supply the services, while transport adapters apply registered admission. OpenAPI generation projects public/admin contracts at build time.

[HTTP composition](http.ts) supplies separate lazy HTTP and cookie RPC graphs. The gateway selects one using the matched entry's transport in the single generated ingress table. Each graph acquires its own generated routes and context providers with the same native guard; loading bootstrap HTTP does not acquire the RPC graph. Cookie RPC holds the trusted session reader and mutable request/response header callbacks through provider construction and procedure execution. Native authentication reads its fresh cookies after a sign-in; it does not reuse the invocation's earlier anonymous admission result. Framework cookie effects stay in the [Vinext adapter](../../../saas-vinext/src/utils/request-transport.ts).

The starter [server input](../../../../apps/starter/server/README.md) owns its final contract exports, commercial JSON bundling and selected Action/request adapters. Application business callers can supply native providers to `createSaasServices` and use the native catalog constructors; no direct starter import belongs in shared runtime code.

## Domain composition

| Path | Responsibility and local navigation |
| --- | --- |
| [admin/README.md](admin/README.md) | Staff system and database tools. |
| [analytics/README.md](analytics/README.md), [billing/README.md](billing/README.md), [communications/README.md](communications/README.md) | Analytics, commerce and messaging providers. |
| [cms/README.md](cms/README.md), [content/README.md](content/README.md), [seo/README.md](seo/README.md) | CMS, public content and SEO capabilities. |
| [identity/README.md](identity/README.md), [teams/README.md](teams/README.md) | Identity, session, team and workspace capabilities. |
| [promotion/README.md](promotion/README.md) | Promotion and checkout providers. |
| [platform/README.md](../../../saas-cloudflare/src/composition/README.md), [scheduler/README.md](scheduler/README.md) | Platform bindings and task-scoped jobs. |
| [tests/README.md](tests/README.md) | Composition behavior and transport entry tests. |

Factories select concrete dependencies and lifetimes; they do not copy domain policy. Reusable RSC reads use request caching, while mutations and task work create their required capabilities at the owning entrypoint.

For operation migration and provider timing, read the [contract-driven migration guide](../../../../docs/development/contract-driven-migration.md). For API transport internals, read [API internals](../../../../docs/api/internals.md); for ownership and dependency direction, read [module design](../../../../docs/engineering-governance/module-design.md). Each domain README links to its native service contract.
