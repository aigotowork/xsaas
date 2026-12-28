# API, OAuth, and MCP internals

> [文档地图](../README.md) · [领域入口](README.md)

Where each piece of the public surface lives and why it is built this way. The rules an agent must
not break are in `AGENTS.md`; how a *fork* adds its own surface is in
[`extending-api-and-mcp.md`](extending.md).
For cross-transport migration principles, pilot limitations, and proposed enforcement, read the
[migration guide](../development/contract-driven-migration.md) before migrating existing operations.

One Zod/oRPC contract becomes a typed server implementation, an OpenAPI operation, an entry
in the server-rendered reference at `/docs/api`, an MCP tool, a generated SDK call and a CLI command. Hono app in `packages/saas-server/src/runtime/http/` at
`/api/v1`, spec at `/api/v1/openapi.json`, OAuth 2.1 provider wrapping the Worker in
`apps/starter/host/worker-entrypoint.ts`, MCP server at `/mcp`.

All `/api/*` requests enter `packages/saas-server/src/runtime/http/gateway.ts` from the Worker; no endpoint lives under
`apps/starter/host/src/app/api`. The [HTTP ownership entry](../../packages/saas-server/src/runtime/http/README.md) explains ordinary JSON, private browser,
resource and provider boundaries. Existing browser, search, feedback and Stripe addresses are retained.
Search and feedback are public contracts; private bootstrap and inspector HTTP derive from browser
contracts and use the native typed browser client. Resources and Webhooks keep their protocol adapters.
Versioning does not imply authentication:
`publicOperation` defaults to `auth: "bearer"`, while an operation can explicitly declare
`auth: "none"`. The HTTP policy adapter invokes the existing OAuth provider only for bearer
operations, then enters the bound procedure. Admin contracts and their scope catalog stay separate.

`POST /api/v1/auth/reset-password` is the public example. Its contract declares business input
`{ token, password }`, output, `auth: "none"` and `rateLimit: "RESET_PASSWORD"` once. The reset email
token authorizes the mutation inside the service. `packages/saas-server/src/runtime/http/routes/authentication/authentication.ts` binds the implementation
once with `implement(...).$context<...>().use(operationMiddleware)`. HTTP and generated Server
Actions supply a request-scoped operation context from `packages/saas-server/src/runtime/operation/operation.ts`. Its authorization
promise is shared by early transport admission and native oRPC middleware, so the operation's rate
limit is charged once. HTTP admission remains before body decoding. The Action adapter derives its
schema and name from the procedure and retains next-safe-action hooks, localized errors and tracing.
Password confirmation remains form-only.
No per-operation controller or middleware function is required. The operation joins OpenAPI and
SDK/CLI generation and stays hidden from MCP. An unmatched API path or unsupported method has no
operation authentication policy and returns the same API404 problem for anonymous and authenticated
callers. Matched bearer operations still authenticate before validation.

```mermaid
flowchart LR
    HTTP[HTTP /api/*] --> Gateway[Hono gateway]
    Gateway --> H[Contract HTTP adapter]
    Action[Server Action export] --> A[Contract Action adapter]
    H --> P[Memoized request policy]
    A --> P
    P --> O[oRPC middleware and procedure]
    O --> S[Account service]
    S --> DB[Native authentication and D1]
```

The operation context binds trusted client IP, optional team ID and contract policy to one invocation;
neither the service nor the shared policy reads Hono or Next request globals. HTTP
owns status codes, problem documents and quota headers; next-safe-action owns its result shape and
localized UI errors. `createContractAction({ procedure, createContext })` requires an invocation-local
factory for the procedure's full native initial context, including the same admitted `operation`
and required domain capabilities. HTTP supplies its admitted operation separately from its required
capability providers. Both validators receive the original input; the Action adapter passes raw
`clientInput` to oRPC so a transform never receives an already transformed value. Independent raw
and parsed input/output types remain intact. The service receives the validated command without
parsing it again. Browser-only commands and rich projections retain private contracts under
`packages/saas-server/src/contracts/browser/`, bound under `packages/saas-vinext/src/actions/operations/` for Actions or selected
`packages/saas-server/src/runtime/http/browser/` HTTP; they do not enter public/admin documents or consumer packages.
Bearer operations still require a real API principal; the adapter does not turn
a browser session into a bearer credential.

Public procedures of any audience can explicitly permit cookie-session Actions with `sessionAuth: "required"`
or `"verified"`; the latter also requires a verified email. HTTP remains bearer-only, including
its original scope/audience restrictions. `createBrowserOperationContext` supplies the same trusted
facts and admission to Actions and internal RSC reads. `resolvePageRead({ operation, read })` uses the
contract's admission policy and tracing identity and supports
a richer server-only service projection while reusing operation policy and the shared localized
error normalizer; it does not route that projection through, or widen, the public output schema.

Each public/admin operation requires `serverAction: false` or a generated module name such as `"profile"`.
`publicContractDomains` in `packages/saas-server/src/contracts/public/index.ts` binds each domain's pure contract and
implementation module/export once. The same root derives the public contract, the complete typed
HTTP router in `packages/saas-server/src/runtime/http/runtime/generated-router.ts`, and static async exports under `apps/starter/generated/actions/`.
Its `contextProviders` metadata identifies required application factories. Generated application
composition selects implementations; generated HTTP bindings consume typed required providers
without importing application code. A matched request acquires only its domain capabilities.
Generated Actions select those providers within the invocation, after admission.
There is no separate Action operation allowlist or per-domain HTTP mount list. Generation rejects
duplicate operation keys/IDs/routes and invalid Action admission; native `implement(publicContract)`
constrains implementation coverage. Admitted Action names are unique across all surfaces and generated
modules; a private staff operation uses its own operationId when it differs from a public operation.
Action exports import their domain router directly, so they do
not evaluate every API service. Generation itself reads only pure contracts.
`adminContractDomains` similarly drives the separate admin contract and generated domain mounts in
`packages/saas-server/src/runtime/http/admin/generated-routes.ts`, preserving CMS deployment flags and lazy, per-App capability providers.
`browserContractDomains` selects Actions or explicit private HTTP method/path metadata. A generated pure
HTTP contract feeds the native browser client; generated ingress and lazy domain mounts use the same root.
Matching public/admin operations are reused directly; private operations do not acquire public/admin discovery visibility. Admin browser admission requires the existing live
cookie-admin gate; CMS capability preflight runs before auth/quota. `contextProviders` or one
`createContext` domain descriptor selects required native dependencies; optional `onSuccess`
supplies browser completion without per-operation adapters.
Native `type<T>()` browser output schemas retain rich internal types but perform no runtime output validation.
Both `pnpm dev` and `pnpm build` refresh bindings; `pnpm generate:clients` includes this generation
and `pnpm check:clients` detects stale bindings and exports.
After adding or removing an operation while a dev server is already running, rerun generation.
The reset form imports `@xsaas/app/generated/actions/authentication.ts`; it needs no page-local Action file.

`/reset-password/server?token=...` is a comparison route implemented as a React Server Component.
It uses a native form with an inline Server Action, validates confirmation with the shared form schema,
calls the same generated Action and redirects to render success or failure. It has no form hooks,
event-handler props or client state; the surrounding application may still contain Client Components.
Both variants consume a real reset token. The route is excluded from indexing and adds no sitemap entry.

Interactive actions can use `useAppAction` from `packages/saas-client/src/hooks/use-app-action.ts`. It wraps the native
next-safe-action hook with localized default error feedback, optional loading/success messages and
scoped loading-toast cleanup. Pass `feedback: { loading, success, error }` rather than repeating
toast callbacks. Common feedback runs before the caller's additional lifecycle callback; input,
output, status, `execute` and `executeAsync` keep their native types. Set `feedback.error: false`
when a form or another presentation owns its error message. Navigation, form reset and dialog state
stay in the caller's callbacks. Background reads, multi-step browser interactions and the admin
Ant Design message flows can continue using the native hook with their own presentation.

The [implementation design](contracts-and-clients.md) records the architectural
choices. [Consumer packages](../../packages/README.md) document generation, SDK usage and CLI login.
The [API key system design](key-system.md) distinguishes current support from proposed
resource grants, operational controls, lifecycle guarantees, and management interfaces.

## Where things live

| Concern | Home |
| --- | --- |
| Pure operation declarations and domain roots | `packages/saas-server/src/contracts/public/`, `packages/saas-server/src/contracts/admin/`, `packages/saas-server/src/contracts/browser/` |
| Typed handler bindings and HTTP boundary | `packages/saas-server/src/runtime/http/routes/`, `packages/saas-server/src/runtime/http/admin/routes/`, `packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.ts` (`OpenAPIHandler` from `@orpc/openapi/fetch`) |
| Native validation errors to problem+json | `packages/saas-server/src/runtime/http/runtime/contracts/contract-errors.ts` |
| Shared operation preflight | `packages/saas-server/src/runtime/operation/operation.ts` |
| Next-safe-action derivation | `packages/saas-vinext/src/actions/contract-action.ts` |
| Generated HTTP bindings and Actions | Operation `serverAction`, `packages/saas-server/src/runtime/http/runtime/generated-router.ts`, `packages/saas-server/src/runtime/http/admin/generated-routes.ts`, `apps/starter/generated/actions/` |
| Private browser procedure bindings | `packages/saas-vinext/src/actions/operations/`, `packages/saas-server/src/runtime/http/browser/` |
| API ingress / resources / webhook adapters | `packages/saas-server/src/runtime/http/gateway.ts`, `packages/saas-server/src/runtime/http/resources/`, `packages/saas-server/src/runtime/http/webhooks/` |
| Runtime scope/audience policy guards | `packages/saas-server/src/runtime/http/runtime/operation.ts`, `packages/saas-server/src/runtime/http/admin/operation.ts` |
| Generated SDK / CLI packages and runtime | `packages/` |
| Scope catalog | `packages/saas-server/src/runtime/operation/scopes.ts` |
| Audience vocabulary and the `x-audience` extension | `packages/saas-server/src/runtime/operation/audience.ts` |
| `x-mcp` extension and `hiddenFromMcp()` | `packages/saas-server/src/runtime/operation/openapi-extensions.ts` |
| Principal and its AsyncLocalStorage | `packages/saas-server/src/runtime/operation/principal.ts` |
| RFC 9457 problem+json mapper | `packages/saas-server/src/runtime/operation/errors.ts` |
| Field-error vocabulary and Zod-issue mapping | `packages/saas-server/src/runtime/operation/field-errors.ts` |
| Agent-readable prose for keyed `ActionError`s | `packages/saas-server/src/runtime/operation/error-details.ts` |
| Request and response schemas | `packages/saas-server/src/modules/api/schemas/` |
| Generated OpenAPI document | `packages/saas-server/src/runtime/http/openapi/document.ts` |
| RFC 9727 API catalog | `packages/saas-server/src/runtime/operation/api-catalog.ts` |
| Document generation | `packages/tooling/src/codegen/generate-openapi.mjs` via the vite plugin `tools/openapi-document.ts` |
| Neutral document walking | `packages/saas-server/src/runtime/operation/openapi-walk.ts` |
| Docs view model | `packages/saas-server/src/runtime/operation/reference-model.ts` |
| MCP tool derivation and curation | `packages/saas-server/src/runtime/mcp/derive-tools.ts`, `packages/saas-server/src/runtime/mcp/tool-overrides.ts` |
| Agent-client registry | `apps/starter/config/constants/agent-clients.ts` |
| Endpoint paths and flags | `apps/starter/config/constants.ts` |
| Internal scope catalog (`server-only`) | `packages/saas-server/src/runtime/operation/admin-scopes.ts` |
| Internal route declaration and guard | `packages/saas-server/src/runtime/http/admin/operation.ts`, `packages/saas-server/src/modules/administration/admin-principal/` |
| Internal Hono app and its routes | `packages/saas-server/src/runtime/http/admin/index.ts`, `packages/saas-server/src/runtime/http/admin/routes/` |
| Internal document, and the producer for its one route | `packages/saas-server/src/runtime/http/admin/generated-document.ts` |
| Internal document route (admin cookie session or admin bearer) | `packages/saas-server/src/runtime/http/admin/openapi-endpoint.ts` |
| Internal MCP server | `packages/saas-server/src/runtime/mcp/admin.ts` |
| Internal key minting | `packages/saas-server/src/modules/account/administration/` |
| Server-side OAuth lifecycle tuning | `packages/saas-server/src/modules/oauth/policy/oauth.ts` |
| Both KV key-space registries | `packages/saas-server/src/runtime/policy/cache/kv-prefixes.ts` |
| Rate-limit header formatting | `packages/saas-server/src/runtime/operation/rate-limit-headers.ts` |

The document is built once at build time and shared by the `openapi.json` route, the docs page, and
MCP. `packages/saas-server/src/contracts/openapi.ts` uses stable oRPC 1.16.1 and its Zod 4 converter; generation never
loads the service handlers. SDK/CLI generation consumes the same `{public, admin}` envelope.
It is walked through `openapi-walk.ts` so the docs and MCP never import each other, and
`reference-model.ts` takes its operationId → tool-name map from its caller for the same reason.

## Service composition

The notification implementation binds `adminNotificationContract` with native oRPC
`implement(...).$context<AdminNotificationContext>()`. Its handlers call only the injected
`NotificationAdministration` capability. `createAdminApiApp(dependencies)` mounts the stateless
routers and requires `AdminApiDependencies`; it never imports the concrete application providers
or exports an initialized default app. Public and admin route files declare routers,
without an extra route factory between the domain capability and the API App.

`packages/saas-server/src/composition/public.ts` creates the public API from required capability providers and shares
that instance with MCP and OAuth dispatch. `packages/saas-server/src/composition/http.ts` supplies the same API plus
the generated private browser HTTP bindings, native authentication, resource and webhook handlers to the gateway. Authentication is
selected per operation by `createApiOperation({ authenticate, ...httpDependencies })`, independently of URL prefixes.
Plain-Request session reads use native Better Auth admission; they do not depend on a Next cookie
scope or the old KV-session hydration graph. Required HTTP dependencies also supply live-admin
checks and invocation attribution; runtime adapters do not look up application services.

`packages/saas-server/src/composition/admin.ts` is the internal composition root. `createAdminApplication()` selects
concrete providers, creates one API App and exposes its API and lazy MCP handler. The Worker owns
one initialization promise per isolate. The MCP adapter receives that same API instance through
its required API, identity and bearer-resolver inputs instead of importing a default app. MCP stays behind a dynamic
import, and no service or database session is constructed at app registration time. Tests create
independent application graphs through the same native entrypoint.

`createContractRoutes` infers required context with `InferRouterInitialContext`, requiring
`createContext` for routers with required dependencies. The provider may be asynchronous and can
read the Hono context. It runs after the operation guard and before native input validation;
factories assemble capabilities without performing domain mutations. The bridge supplies the common `operation`
context automatically, so the provider only supplies domain dependencies. Native `OpenAPIHandler` owns parameter
decoding, input/output validation and response serialization; the Hono bridge does not parse HTTP
inputs itself. Detailed input declares query, body, path and headers independently of the HTTP
method. Compact input follows oRPC's convention (GET query; otherwise body, plus path parameters).
Contextless routers retain their existing bindings. Mapped errors pass an encoded stream through the
native Fetch serializer so their `application/problem+json` header, error fields and request ID survive;
ordinary successful output continues through native JSON serialization. Object error bodies would have
their media type overwritten, while Blob response bodies also acquire file disposition.

`packages/saas-server/src/composition/communications/notifications.ts` composes the domain factory with D1/access adapters and a
clock. Domain code never imports this application directory or oRPC. Transport inputs reuse
bounded domain schemas, and matching domain results return directly. Mapping remains appropriate
where representations differ, such as Feedback's Date-to-ISO projection. Native declarations,
[lifetime guarantees](../../packages/saas-server/src/modules/notifications/README.md) and injected router tests form the example;
the public API uses the same dependency boundary. Domain policy never selects an application
implementation, database session or current principal. Static routers, schemas and pure selectors
remain reusable modules; they need no service factory.

## Discovery: `/.well-known/api-catalog`

RFC 9727. One RFC 9264 linkset with a context per published API — `/api/v1` and `/mcp` — naming the
OpenAPI document (`service-desc`), the human docs (`service-doc`, both the page and its `.md`
twin, each with its own media type), and the RFC 9728 protected resource metadata (`service-meta`)
of each. It is what an agent that knows only the origin reads
first, so it answers before any credential check, from the same edge fast path as `openapi.json`
in `apps/starter/host/worker-entrypoint.ts`, on `GET` and `HEAD` alone.

The document is built from constants in `packages/saas-server/src/runtime/operation/api-catalog.ts` and serialized once per
isolate. Its titles are untranslated on purpose: it is a machine response, and the edge has no
request scope to read a locale from. Every HTML response advertises it with a `rel="api-catalog"`
`Link` header, and `RootShell` renders the same relation as a `<link>` — the two channels llms.txt
already uses.

## Scope and audience: where the check goes

The REST/MCP `team` resource is a workspace tenant, either `kind: "personal"` (one durable owner)
or `kind: "shared"`. See [Personal and shared workspaces](../identity/workspaces.md). A personal
workspace's scoped key still uses the team audience; the existing account-wide `personal`
credential audience does not mean "personal workspace only". Live ownership/membership checks
and product-mode collaboration policy apply inside the services for cookie and machine callers.

Three layers, on purpose — defense in depth for a public credential boundary, not accidental
duplication. Put a new check at the layer that owns the rule. Both only ever narrow a caller's live
permissions, never grant one, and a cookie session has no principal in scope and is unaffected by
either.

1. **Transport** (`apiOperation` → `policyGuard`): declares the operation's scope and audience,
   which both documents them and refuses early, ahead of every validator — a credential that may not
   call an operation at all must not learn its request schema from a 400.
2. **Team service chokepoint** (`requireTeamPermission` → `assertTeamAudience`): every team-scoped
   service re-asserts the audience, so a route that forgets to declare one still cannot act on a
   foreign team.
3. **Account-only services** (`createApiKey` → `assertAccountAudience`): services that mint
   credentials or perform other high-risk account operations re-assert account audience themselves,
   so reaching one past the transport layer changes nothing.

`audience` is `"account"`, `"team"` (addresses a `teamId` path parameter), or `"any"` — a
team-scoped API key (`teamId` set) is refused outside its team, and a route that declares no policy
fails the route-table audit in `tests/integration/api-route-policy.test.ts`. `policyGuard` asserts the
audience before the scope: a team key cannot hold an account-only scope, so a scope-first refusal
would send an agent after a grant it can never be given.

### The one unscoped operation

`GET /api/v1/credential` (`getCredential`) declares `scope: null`, the only operation that does. It
reports what the calling credential is — kind, audience, its team, and the scopes **in force** — so
a caller refused by a guard can find out what it actually holds instead of guessing from a 403. Gating it behind a scope would fail exactly the caller it exists for.

It reports the credential, never the account: `/me` answers "who owns this" and stays account-only,
so a team key cannot reach it. That split is what lets this route be unscoped without widening what
a team key can see. `team` is read off the audience the principal already carries, so the route
costs no D1 read and still names the team after the owner has lost the membership — the state that
makes such a key inert. It reports the team id alone, because `getTeam` and `listTeams` gate the
name and the slug behind `teams:read` and this route holds no scope at all. `team: null` therefore
means one thing only: the credential is personal.

For `auth: "bearer"` operations, `scope` is `ApiScope | null` on `ApiOperationPolicy`. It stays required, so a forgotten
scope is a compile error, and `null` is a word you have to write. Three things keep that word from
becoming a loophole: `securityForScope()` still emits both security schemes (an empty scope list
demands a credential; *no* security would be public), `policyGuard` falls back to
`requirePrincipal()`, and two audits pin the exception. The route-table audit in
`tests/integration/api-route-policy.test.ts` fails unless the null-scope operations are exactly
`getCredential`, a GET with `audience: "any"`; `tests/integration/api-openapi-spec.test.ts` fails
any unscoped operation that is not a GET. A write whose grant nobody checked must never mount.

### Scopes a team key may not hold

A scope whose every operation declares `audience: "account"` is dead weight on a team key — the
audience guard refuses it whatever the scope says. `API_SCOPES` therefore flags each entry
`accountOnly`, and four places read it. `scopesForAudience` owns the narrowing rule itself:

- `createApiKey` and `updateApiKeyScopes` refuse the combination, so it is never written. The
  refusal lives there rather than in `createApiKeySchema` on purpose: a custom Zod refinement
  reaches a machine caller as a bare `invalid_value` on `/scopes`, while the service names the
  offending scopes and the way out through `packages/saas-server/src/runtime/operation/error-details.ts`.
- `ScopePicker` offers a team key only the scopes `scopesForAudience` leaves, so the combination
  never arrives from the settings UI at all.
- `toPrincipal` in `packages/saas-cloudflare/src/runtime/kv-api-key.ts` narrows, so a key issued before the rule existed
  resolves without those scopes rather than needing a migration.
- `toSummary` in `packages/saas-server/src/modules/api-keys/api-keys.ts` narrows every read of a key, so the settings page
  and `GET /api-keys` show the same grant the resolver enforces.

The flag is a denormalized copy of what the route table says, kept in the catalog so key creation
never has to import the OpenAPI document into a page bundle. Two tests in
`tests/integration/api-route-policy.test.ts` audit every flag against the mounted routes, so mounting a
team route under an account-only scope fails CI until the flag moves with it.

`projectApiScopeResources` in `scope-summary.ts` derives the UI's resource/action matrix from this
same catalog. It preserves catalog order, exposes each action's scope and eligible audiences, and
marks credential management sensitive. An absent action is unsupported: `invites:write` does not
invent `invites:read`. The UI translates resource ids using its existing resource labels. No new
scope, catalog endpoint or implicit read grant is involved.

### API Key availability and current authorization

The `apiKeys` runtime feature (`FEATURE_API_KEYS_ENABLED`, default on) gates API Key admission,
creation and scope changes. `packages/saas-server/src/modules/api-keys/feature.ts` owns the native guard. Authenticated
browser/OAuth creation and scope updates return `PRECONDITION_FAILED` (HTTP 409) with an actionable
disabled reason. Browser management and authorized OAuth listing/revocation remain available for
recovery. Disabled API Key authentication follows the provider's standard HTTP 401 `invalid_token`
path, including credential introspection; it is not an admitted credential's precondition failure.
Feature-state or authoritative credential read failures fail closed with service unavailable (503).
Disabling the feature preserves the rows and does not permanently revoke keys.

Each API Key authentication reads current D1 key and owner state; KV snapshots cannot authorize
scopes, audience, expiry or revocation. Provider props and inherited MCP credentials are refreshed
before dispatch. A committed scope update or revocation applies to authentication that starts
after the commit; requests already in flight may finish. Current team permissions remain with the
business services. The calling credential's explicit scopes bound child grants, and a child key
cannot outlive an expiring parent API Key.

Public key responses name only public scope enum values. Create alone returns `{key, secret}`;
list/update map an explicit metadata projection and revoke returns `{success: true}`. Response
validation errors discard the invalid output and its cause before logging, because it may contain
the newly issued secret. OpenAPI, MCP output schemas and generated SDK types preserve this split.

## The internal admin surface

A second REST API at `/api/admin/v1` and a second MCP server at `/mcp/admin`, for staff tooling.
Neither appears in the published OpenAPI document, the RFC 9727 catalog, `llms.txt`, the sitemap,
or any `WWW-Authenticate` challenge. They are documented for staff at `/admin/api` and nowhere else.

**The mechanism is a separate catalog, not a filter.** `ADMIN_SCOPES` lives in
`packages/saas-server/src/runtime/operation/admin-scopes.ts`, never in `API_SCOPES`. Every surface that publishes a scope — OAuth
`scopesSupported`, RFC 9728 resource metadata, the DCR allowlist, the consent clamp, the settings
scope picker, the API key request schema, and the OpenAPI security scheme's scope map — reads
`API_SCOPE_NAMES`. None of them can name a scope that is not in that array, so hiding an internal
scope needs no filter in any of those files and no future edit can forget one.

That module is `server-only` for the same reason: `scopes.ts` is imported by client components, so
anything defined there ships in public JavaScript. Importing the internal catalog from a client
component is a build error rather than a tree-shaking assumption.

**Two documents, one generator run.** `packages/tooling/src/codegen/generate-openapi.mjs` prints
`{"public": ..., "admin": ...}`, and the vite plugin splits it into `virtual:api-openapi-document`
and `virtual:admin-openapi-document`. Before printing, the generator asserts the public half
contains no admin scope name and no admin path — the one point both documents exist in the same
process, and where a leak would actually be introduced. The internal document is read by
`packages/saas-server/src/runtime/mcp/admin.ts`, by the `/admin/api` page, and over HTTP at `ADMIN_API_OPENAPI_PATH` — and by
the private SDK/CLI generation root. Public packages never import private artifacts.

**The internal document over HTTP.** `ADMIN_API_OPENAPI_PATH` (`/api/admin/v1/openapi.json`) is the
one internal path a browser may read. `packages/saas-server/src/runtime/http/admin/openapi-endpoint.ts` has two doors, because
the two credential kinds arrive by different routes:

- **Cookie.** The OAuth provider refuses a request that carries no bearer token before any handler
  runs, so a browser never reaches the funnel. `handleApiRefusal` in `apps/starter/host/worker-entrypoint.ts` gives
  that refusal a second chance: it resolves the session from the raw `Cookie` header with
  `getSessionFromRequestCookies` and re-reads the role from D1 with `isLiveAdmin`. This door
  depends on the provider answering a credential-less request with exactly 401; a library upgrade
  that returns 403 would skip it, which is why the integration test sends a real cookie request.
- **Bearer.** An admin API key or an OAuth grant is validated by the provider onto `ctx.props`
  exactly as for every other internal request, and `adminApiHandler` answers from the wrapper
  before it builds the Hono app. `assertAnyAdminPrincipal` gates it: any internal scope reads the
  document, not `admin:read` specifically, because a write-only key is mintable and must be able
  to see the reference.

The document path answers its own refusal on every method, not only the two that serve it. The
provider stamps a `WWW-Authenticate` challenge on each `apiHandlers` 401, so an unsafe method that
fell through would advertise the path; `handleApiRefusal` matches the path alone and replaces that
401 with the same problem+json a credential-less `GET` receives.

The route is *not* a Hono route on `adminApiApp`, so the internal app still publishes no document
route and `tests/integration/admin-api-route-policy.test.ts` keeps auditing that every mounted
internal route went through `adminOperation`. Like `/mcp/admin`, the endpoint stays unadvertised:
every refusal is problem+json with no `WWW-Authenticate` challenge and no endpoint name, the
response is `Cache-Control: no-store`, and the path appears in no published document.
`tests/integration/admin-openapi-endpoint.test.ts` pins all of it.

**Authorization is two independent facts.** `assertAdminPrincipal` requires the operation's
`admin:*` scope *and* re-reads the account's role from D1 on every request. `assertAnyAdminPrincipal`
is the same gate for the two entry points that admit any internal scope, the MCP session and the
document route; both share one role check. It reads the principal
passed to it rather than ambient state: a route runs inside `runWithPrincipal`, but the internal MCP
server asserts once while *building* a session, before any dispatch has entered that storage. The role is not taken
from `principal.user.role`: OAuth identity can come from a KV snapshot, while API Key identity is
loaded from current D1 state. The admin gate independently checks D1 so a demotion applies to every
credential kind without waiting for a snapshot to expire. A caller who is not a live
admin gets the same refusal whether or not the scope is present, so a non-admin cannot learn that a
second scope catalog exists.

**Internal keys are invisible to the owner-facing listings.** `listUserApiKeys` returns
`PublicApiKeySummary[]` and filters out any key holding a scope outside the public catalog, which
covers both account settings and `GET /api/v1/api-keys`. That exclusion is load-bearing: the REST
listing is reachable with `api-keys:read`, a scope a third-party OAuth client can hold, so listing
an internal key there would publish the internal scope names to exactly the audience the separate
catalog exists to keep them from. Internal keys are managed at `/admin/api`.

**Demotion revokes them.** `setUserRole` in `packages/saas-server/src/modules/account/administration/users.ts` is the only path in the app
that writes `user.role` — the column has no other writer — so it is also the only place that can
clean up after a demotion, and it does: writing a non-admin role revokes every internal key that
user holds and every OAuth grant that carries an internal scope, before the session refresh that
purges their bearer snapshots. Both cleanups are bounded — the key sweep chunks its id list under
D1's parameter cap, the grant sweep runs in small batches — and each one carries its own `.catch`,
so a failure in either store can neither skip the other nor skip the session refresh. Revoking the
grant also stops a demoted user's account settings from listing `admin:*` on a connected app, and
stops a later re-promotion from restoring that grant without fresh consent. The role check alone
already makes those keys powerless, but a powerless key is still a live secret its owner can no
longer see, since the owner-facing listings exclude internal keys and `/admin/api` needs the role
they just lost. Revoked rather than deleted, per this codebase's rule for a spent credential: the
row stays as history and its hash can never be re-issued. The cleanup runs whenever the new role is
not admin rather than only on an observed transition, so it also repairs a key that survived a
demotion done straight in the database.

**Two ways in, both gated.** An `admin:*` scope reaches a credential either as an API key minted by
`createAdminApiKey` — from the admin panel, by a signed-in admin — or as an OAuth grant, so agent
clients can log in normally. Both doors call one catalog-blind `issueApiKey`, each passing
its own scope predicate and key prefix: `createApiKey` passes `isApiScope`, so the settings action,
the public REST route, and MCP all refuse an internal scope as an unknown name, and
`createAdminApiKey` passes `isAdminScope` after it has proved the admin role. There is
deliberately no REST or MCP operation that mints one of these keys: that would let an admin
credential extend its own lifetime without a human at a browser.

`clampAdminScopesForConsent` owns the OAuth side, and requires both conditions: the consenting user
is a live admin, and the client is verified. The second is the same anti-phishing tier the public
catalog already applies to `api-keys:*` — these scopes address every account, so they sit at least
as high. An admin verifies the client from the consent screen itself (`verifyConsentClientAction`),
so the requirement costs one deliberate click at the moment the decision is being made rather than
a trip to `/admin/oauth-apps` and back.

Discovery follows the same split. The internal endpoints publish their own RFC 9728 document and
bearer challenge from `apps/starter/host/worker-entrypoint.ts`, naming `ADMIN_SCOPE_NAMES`; the provider's own
challenge names the public catalog, which would send a client after a token these endpoints refuse.
`tests/integration/admin-surface-discovery.test.ts` pins both directions.

`tests/integration/admin-api-route-policy.test.ts` audits the internal route table and pins the two
tables apart; `packages/saas-server/src/runtime/operation/admin-scopes.test.ts` pins the catalog separation at every grant point.

## Errors

Machine responses are i18n-exempt by design: throw `ActionError` with a stable code and let the
problem mapper emit `code` plus an untranslated `detail`. Localized copy stays in the message
catalogs; never translate an API payload. New codes need a row on `/docs/api/errors` in every
locale catalog.

Validation failures answer with an `errors` array whose entries are `{ in, pointer, code, params? }`
— the OpenAPI parameter location, an RFC 6901 JSON Pointer, and a code from `FIELD_ERROR_CODES`.
Those codes are derived from the *shape* of the Zod issue, never from a `Validation.*` catalog
key, so message copy stays free to change and a schema needs no per-field wiring to answer
correctly. Both vocabularies publish as enums in the document and as tables on `/docs/api/errors`,
so adding a code means a catalog row in every locale.

A keyed `ActionError` reaches an agent as prose only if its key has an entry in
`packages/saas-server/src/runtime/operation/error-details.ts`; without one it collapses to the generic sentence for its status
code. Any refusal a caller can act on — a limit hit, a bad argument, a missing permission — needs a
row there that names the limit and the way out.

## Rate limiting

Throttling reuses the app's KV limiter; there are no Cloudflare ratelimit bindings.
`RATE_LIMITS.API_AUTHED` (per credential) and `RATE_LIMITS.API_ANON` (per IP, charged only on failed
authentication) live in `packages/saas-cloudflare/src/runtime/with-rate-limit.ts` and are applied by
`packages/saas-server/src/runtime/http/middleware/rate-limit.ts`.

An operation may additionally declare a `rateLimit` bucket in its contract. HTTP and the derived
Server Action enforce that policy through `packages/saas-server/src/runtime/operation/operation.ts`, using the same trusted IP
key. A public operation does not enter the bearer credential limiter.

Every response states the charged bucket with the `RateLimit-Limit` / `RateLimit-Remaining` /
`RateLimit-Reset` fields of draft-polli-ratelimit-headers-02, formatted in
`packages/saas-server/src/runtime/operation/rate-limit-headers.ts` — a 429 describes the bucket that refused it. Where the limiter
is bypassed (non-prod, `APP_TEST_MODE`) no headers are sent, rather than advertising a quota nothing
enforces.

## No request scope in the API and MCP entrypoints

Both are plain Worker handlers with no App Router request scope. In shared `src/lib/**` and
`src/utils/**` code, `getTranslations` from `@xsaas/saas-vinext/i18n/server.ts` throws — use `getTranslator` from
`@xsaas/i18n/translator.ts` — and `cookies()`/`headers()` throw unless an ALS-principal check short-circuits
first, as `getUserLocale` does. `packages/saas-server/src/runtime/operation/shared-service-imports.test.ts` guards the import half.

## MCP derivation

Tools are derived from the document, never hand-written. Curate with `MCP_TOOL_OVERRIDES` (rename,
re-describe, or hide by `operationId`), with `...hiddenFromMcp()` in a route's `apiOperation` to
hide it at the endpoint, or with `registerCustomTools` in `packages/saas-server/src/runtime/mcp/index.ts` for tools that have no
REST equivalent.

Derivation reads the build-time document and is memoized per isolate in `packages/saas-server/src/runtime/mcp/index.ts`, compiled
tool schemas included: the transport is stateless, so every JSON-RPC POST rebuilds the server and
re-registers every tool, and `fromJsonSchema` compiles a validator rather than wrapping the schema.
Never move that work, or the document, back to runtime — see
[`worker-hot-path-and-bundle-size.md`](../runtime/worker-hot-path-and-bundle-size.md).

Dispatch stays in-process through the injected API instance's `fetch` inside `runWithPrincipal`; a Worker cannot fetch
its own URL (error 1042).

New or churning agent clients are a one-file edit in `apps/starter/config/constants/agent-clients.ts`. Snippets are
code and stay untranslated; only the chrome around them is localized.

## KV prefixes

Both registries live in `packages/saas-server/src/runtime/policy/cache/kv-prefixes.ts`, and `APP_KV_PREFIXES` is the authoritative
list. App code owns `apikey:`, `oauthgrant:`, and `oauthgrant-gen:` alongside
`rate-limit:`, `md-page:`, `maintenance-run:`, `maintenance-cursor:`,
`cms-icon-search:`, `worker-zone:`, and `vinext-cache*`. Browser sessions and authentication
proofs are owned by Better Auth in D1; they do not use an application KV key space.

`oauthgrant-gen:` holds one generation stamp per user. Every grant snapshot records the stamp it was
written under, so a purge invalidates all of that user's snapshots by writing one new stamp instead
of enumerating them. A read accepts the snapshot when the two stamps match, and also when no stamp
key exists at all, because the stamp outlives every snapshot written before it. API-key authentication
uses current D1 state; `apikey:` invalidation helpers remain only to clean legacy snapshots, which
cannot authorize a request.

The former `apikey-user:` and `oauthgrant-user:` index prefixes are gone. Their keys carried the
snapshot TTL (300 seconds or less — `API_KEY_CACHE_TTL_SECONDS` in `apps/starter/config/constants.ts` and
`OAUTH_GRANT_CACHE_TTL_SECONDS` in `packages/saas-server/src/modules/oauth/policy/oauth.ts`), so any left in production self-expire
and no cleanup job is necessary.

`OAUTH_RESERVED_KV_PREFIXES` (`client:`, `grant:`, `token:`, `enterprise-jti:`) belongs to
`@cloudflare/workers-oauth-provider` — never read or write those from app code. `OAUTH_KV` is a
second binding onto the same namespace because the library hardcodes that name. The two sets must
stay disjoint; `packages/saas-server/src/modules/oauth/kv-prefixes.test.ts` enforces it, and the library's key usage
(including its `list()` prefixes) is re-audited on every upgrade.

The audit also checks whether each library `put` carries a TTL, and which config makes it
conditional. Known gaps: the library drops the grant TTL when `refreshTokenTTL` is undefined, and
it writes `client:` with no TTL from `helpers.createClient()` and `grant:` with no TTL on the
implicit flow.

## The reference UI at /docs/api

`/docs/api` is the public endpoint directory. It renders grouped method/path/summary links from
`buildApiReferenceView`, with a small search/method filter. `/docs/api/operations/[operationId]`
renders one operation's parameters, scopes, request and response examples, and error statuses.
Both use the ordinary docs layout and remain server-rendered, readable without JavaScript.

- `packages/saas-server/src/runtime/operation/reference.ts` shares the build-derived view and selects summary-only props before
  passing the index to RSC components. Development Flight can serialize server component props;
  never pass all operation schemas to the directory and hide them with CSS.
- Operation links use `apiOperationPathname` from `packages/saas-server/src/runtime/operation/reference-paths.ts`. The `operations`
  segment separates operation IDs from static siblings such as `errors`. Missing IDs return 404.
  Directory links do not prefetch every detail page. Browser Back restores shallow query filters;
  the detail's directory link returns to its original entry. Old `#operation-*` links still locate
  the directory entry, which links onward to the full reference.
- Rendering pieces live in `apps/starter/host/src/app/[locale]/(marketing)/docs/api/_components/`. Field rows, JSON
  examples and `curl` remain server-rendered. The client filter only hides directory entries by
  the shared `data-api-*` attributes; it does not ship another OpenAPI document to the browser.
- Authentication, protocol and rate-limit guidance is in a native disclosure on the directory,
  with full content preserved in Markdown. Authentication and error guides remain shared docs.
- Search results link directly to operation details. The same derived operation paths feed code
  page facts for canonical/hreflang metadata, the sitemap and llms.txt. OpenAPI is loaded lazily
  for these facts, never eagerly from generic public-page metadata. No manual operation list is
  maintained. SEO title/description use the operation summary within the existing page-facts
  limits; full OpenAPI descriptions belong in the reference body. A single invalid fact makes
  discovery incomplete, so [code facts tests](../../packages/saas-server/src/modules/content/sources/code.test.ts) validate
  the actual directory schema. Directory Markdown contains links; each detail has its own `.md` rendition.
- Presentation rules — nullable-union collapsing, nesting depth, example values, the shared error
  shape — remain in the tested view model. Swagger below owns interactive API execution.

This organization removes the all-details-in-one-response requirement. It does not establish a
Vinext payload threshold or prove which runtime boundary caused the previously intermittent
stream close; final verification covers complete HTML, native RSC index/detail navigation,
history restoration, Markdown, metadata and unknown-ID behavior together.

## The standalone browser at /swagger

`API_SWAGGER_PATH` names the localized `/swagger` developer tool. It uses the public page layout
outside the MDX/CMS document tree and docs sidebar. The API reference and public footer link to it.
`STATIC_PUBLIC_ROUTES` registers its metadata and discovery surfaces; docs search does not index
it as a document. Its local Swagger assets load only when opened and consume the same
`/api/v1/openapi.json` contract. See [Swagger maintenance](reference-ui.md) for the pinned version,
static asset generation and browser lifecycle. The previous unshipped nested route was removed.

## Docs search over these pages

Docs search has two halves, merged by `searchDocs` in `packages/saas-server/src/modules/content/docs/search.ts`. CMS entries come
from the FTS5 table `cms_entry_search`, which joins `cms_entry` and so can only ever hold CMS rows.
The pages above — and every API operation detail — are matched in memory instead, by
`packages/saas-server/src/modules/cms/search/docs-route-search.ts`.

- Route text is read from the locale catalog, not from JSX: each `INDEXED_DOCS_ROUTES` entry's
  `metaNamespace` identifies its adjacent prose namespace, and the index takes every string and
  nested content tree such as `ApiErrors.codes`. Adding a docs route uses that same declaration;
  adding text to an existing page needs nothing.
- Operations are indexed from the build-time document by `operationId`, path, method, tags, and
  scope, and resolve to `apiOperationPathname(operationId)` — the same detail path the directory
  renders, shared by page facts and Markdown routing.
- Both halves tokenize through `packages/saas-server/src/modules/cms/search/search-tokens.ts` so one query cannot mean two things.
  Route hits carry no bm25 score to blend with, so ordering is by match strength: a title or heading
  hit ranks above the CMS rows, a body-only hit below them.
- Route search does not depend on the CMS `enableSearch` flag — these pages exist in a fork that
  turns CMS search off.
- Unit tests resolve `virtual:api-openapi-document` to `tests/fixtures/api-openapi-document.ts`
  (aliased in `vitest.unit.config.ts`); the real document needs the vite plugin in `tools/`.

## Docs surfaces to keep in sync

`/docs/api`, `/docs/api/operations/[operationId]`, `/docs/api/errors`, `/docs/authentication`, and `/docs/mcp` are app routes under
`apps/starter/host/src/app/[locale]/(marketing)/docs/`, not CMS documents — their chrome links live in
`docs-navigation-chrome.tsx` and `mobile-docs-nav.tsx`. The fork-extension guide is deliberately not
a route (it would get indexed on every deployed fork); it lives at
[`extending-api-and-mcp.md`](extending.md).

A change to the public surface should also be reflected in `packages/saas-server/src/modules/content/llms.ts` and
`apps/starter/host/src/app/sitemap.ts`, which read the content directory's declared code pages. Migration discipline
for `api_key` and `oauth_app` is unchanged: the same
no-DB-defaults, nullable-column, one-migration-per-commit rules as every other table.
