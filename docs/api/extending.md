# Extending the API and MCP in your fork

> [文档地图](../README.md) · [领域入口](README.md)

The REST API, the OpenAPI document, and the agent tool surface are one pipeline: describe an
endpoint once and it appears in all three. This page is the map of where each kind of change
belongs.

Related surfaces on the deployed site: `/docs/authentication` for how credentials work, and
`GET /api/v1/openapi.json` for the generated OpenAPI document.
For existing-operation migrations, shared Action exports and common UI feedback, start with the
[migration guide](../development/contract-driven-migration.md); it records supported admission, private browser boundaries and remaining limits.

First select the owner. Reusable SaaS behavior belongs to the owning module in
`packages/saas-server/src/modules/`; product-only behavior belongs to `apps/<id>/server/` and
its pure contracts to `apps/<id>/contracts/`. Each application's `server/contracts.ts` selects
the final public/admin/browser domains consumed by generation. Starter re-exports the shared
roots; Example selects narrow shared domains and its own Library operations. Adding a shared
domain does not install it in every application. Follow the migration guide's
[domain-change workflow](../development/contract-driven-migration.md#从领域能力请求到双应用交付)
for design, compatibility, data evolution and delivery.

## Adding an endpoint

Declare the operation in `packages/saas-server/src/contracts/public/<domain>.ts` using `publicOperation` and existing
Zod schemas. The contract contains HTTP method/path, stable operationId, scope/audience, descriptions,
input and output. Authentication defaults to `auth: "bearer"`; use `auth: "none"` for an explicitly public operation in the same versioned API. Detailed inputs separate `params`, `query` and `body`:

```ts
export const widgetContract = {
  createWidget: publicOperation({
    operationId: "createWidget",
    serverAction: false,
    method: "POST",
    path: "/widgets",
    tags: ["Widgets"],
    summary: "Create a widget",
    description: "What the operation creates, changes, and returns.",
    scope: "widgets:write",
    audience: "account",
    successStatus: 201,
    successDescription: "The created widget.",
    input: z.object({ body: createWidgetSchema }),
    output: widgetSchema,
  }),
};
```

Add any new scope to `packages/saas-server/src/runtime/operation/scopes.ts`. The current
`ApiScope` and `AdminScope` types come from shared catalogs; application domain registration
does not extend them. A product-specific bearer scope therefore also changes that shared
security catalog and its consent/key/UI consumers. Do not bypass this with a cast or
`scope: null`. An application-local scope selection seam would require implementation and
consumer validation before it could be documented as available.
Bind handlers in `packages/saas-server/src/runtime/http/routes/<domain>.ts`:

```ts
const implementation = implement(widgetContract)
  .$context<{ operation: OperationContext; widgets: WidgetService }>()
  .use(operationMiddleware);
export const widgetRouter = implementation.router({
  createWidget: implementation.createWidget.handler(({ input, context }) =>
    context.widgets.createWidget(input.body)),
});
```

Register a shared domain once in `publicContractDomains` in
`packages/saas-server/src/contracts/public/index.ts`. For an application-owned domain, register
it in that application's `server/contracts.ts` instead. The descriptor includes the pure source
needed by browser projection:

```ts
widgets: {
  contract: widgetContract,
  contractSource: { module: "@xsaas/saas-server/contracts/public/widgets.ts", export: "widgetContract" },
  module: "@xsaas/saas-server/runtime/http/routes/widgets.ts",
  router: "widgetRouter",
  contextProviders: {
    widgets: {
      module: "@xsaas/app/server/widgets.ts",
      export: "createApplicationWidgetService",
    },
  },
},
```

Factory descriptors are synchronous unless marked `async: true`. Mark a Promise-returning
`contextProviders` factory or `createContext` factory explicitly; generated contexts await only
those calls. `value: true` injects the export itself and cannot be combined with `async`, `member`
or `withOperation`.

The same registration derives the flattened public contract for OpenAPI, the complete typed router
for HTTP, and any selected Actions. Existing domains need no additional registration when adding an
operation. Do not maintain another operation list or mount each public domain manually.
Import `OperationContext` and `operationMiddleware` from `@xsaas/saas-server/runtime/operation/operation.ts`; `WidgetService`
belongs to the domain. Its factory requires its collaborators explicitly. Application composition
selects the concrete provider and passes it to the API as a required typed dependency. Generated
HTTP bindings acquire only the matched domain's capabilities after admission; API modules never
import the application implementation. Generated Actions use the same provider metadata inside
each invocation, after Action admission and validation. Neither transport retains a request service
at module initialization.
`implement(...).router(...)`
requires every declared operation to have an implementation. Handlers call the same domain services
as server actions. The adapter selects bearer authentication, the principal bridge and rate limiting from operation
policy; tracing and problem+json remain shared. The adapter derives routes and policy guards from the contract; guards run before
HTTP decoding and input validation. The bridge delegates decoding, validation and response encoding
to native `OpenAPIHandler` from `@orpc/openapi/fetch`; only operation policy, context and the project's
problem+json error format are adapted locally. Query and body are independent in detailed contracts;
no HTTP-method heuristic decides which fields the contract may declare.

Use `packages/saas-server/src/contracts/admin/`, `adminOperation` from
`packages/saas-server/src/contracts/admin-operation.ts`, the admin root and
`packages/saas-server/src/runtime/http/admin/routes/` for management machine operations.
Bind with native `implement` and the shared `operationMiddleware`; register once in
`adminContractDomains`. Generated mounting receives the guard constructed by `createAdminOperation`
and retains `ADMIN_API_BASE_PATH` and CMS deployment flags.
An Admin screen's private cookie operation can instead belong to the browser root with
`auth: "admin"`; it need not become a management bearer API. Keep the roots separate.

Admin HTTP uses the same native provider metadata as Actions/RPC. Generation emits
`AdminContextProviders`, `generated/composition/generated-admin-context.ts` and private
`contexts/admin/domain-N.ts` leaves. `composition/admin.ts` passes that graph to
`createAdminApiApp`; add no second `contexts` object or domain factory list there. Bearer
authentication and live-admin/scope admission run before the matched domain's provider is loaded
and called with `{ operation }`. Actor fields use `getOperationActorId`; Promotion's whole-context
factory follows that same admitted actor for both machine and browser calls. Framework factory
overrides remain Action-only. An empty admin selection produces an empty provider graph and
no business leaves. This source change requires central regeneration for both applications,
freshness/type checks and affected real admin HTTP verification before runtime acceptance.

Generate for each affected application explicitly, for example
`pnpm app --app starter generate:clients` and `pnpm app --app example generate:clients`.
This derives operation projections, SDK calls and CLI bindings from the selected native graph and
OpenAPI envelope. `generate:clients --check` checks freshness without writing. Use the selected
application commands `build:clients`, `pack:clients` and `test:clients` for release-consumer checks;
these do not publish packages. Configure names, versions, executable names and environment prefixes
in `apps/<id>/clients/client.config.json`. Root convenience scripts select Starter even when
invoked from another application's directory. See the selected application's `clients/README.md`
for SDK installation, CLI profiles and headless keys.

## Schemas and scopes

All `/api/*` paths are owned by `packages/saas-server/src/runtime/http/gateway.ts`; do not add `apps/starter/host/src/app/api` routes.
Ordinary JSON operations join their contract root and generated mounting. New public operations
normally use `/api/v1` regardless of authentication; existing unversioned search and feedback use
`basePath: API_BASE_PATH`. For native cookie RPC, select `browserHttp: true` on `browserOperation`
when no framework Action is needed (`serverAction: false`); the path is derived as
`/api/browser/operations/<operationId>`. A string `serverAction` already selects that projection.
Existing public bearer operations require explicit `sessionAuth`, and admin operations retain live
cookie-admin admission. Reuse their native procedure rather than declaring a second browser operation.
Explicit browser HTTP routes, such as bootstrap, can instead declare `method` and `path`.
Supply `contractSource: { module, export }` in the domain binding for either projection.
The same root generates the private native client contract and lazy HTTP composition; it does not
publish those operations to public/admin OpenAPI, SDK, CLI or MCP. HTTP-only `http` policy selects
origin admission, bearer rejection, byte limits and cache policy before native decoding.
Provider protocols and binary resources retain explicit adapters; see [HTTP ownership](../../packages/saas-server/src/runtime/http/README.md).
The gateway retains lazy imports and delegates credential validation to the OAuth provider only
when operation policy requires it. Application composition supplies the existing API instance,
required HTTP admission callbacks, generated private bindings, resources and provider adapters.
OAuth dispatch and MCP receive that same API instance; runtime modules do not import application
implementations.

For password recovery, `packages/saas-server/src/contracts/authentication/reset-password.ts` calls `publicOperation`
with `auth: "none"`, `rateLimit: "RESET_PASSWORD"` and `inputStructure: "compact"`. The input is
business data directly, without a `{ body: ... }` wrapper. Its bound procedure in
`packages/saas-server/src/runtime/http/routes/authentication/authentication.ts` is shared by HTTP and the Server Action:

```tsx
import { resetPasswordAction } from "@xsaas/app/generated/actions/authentication.ts";
```

Declare `serverAction: "authentication"` on the operation and run `pnpm generate:actions`; the generator
emits static async exports in that `"use server"` module. Every public operation must explicitly
choose a module name or `serverAction: false`; there is no separate Action allowlist.
Bearer Actions require explicit `sessionAuth: "required" | "verified"`; domain services retain live team/object authorization.
Generation rejects duplicate keys/IDs/routes and invalid Action declarations; the generated
`implement(publicContract).router(...)` constrains complete implementation coverage during typechecking.
Do not add a handwritten page-local wrapper.
`createContractAction` derives the schema and name from the bound procedure. Native oRPC middleware
and transport admission share the request's memoized operation authorization, so the policy runs
before validation without charging the limiter twice. Confirmation fields remain form-specific.
The adapter requires `createContractAction({ procedure, createContext })`; its invocation-local
factory returns the procedure's full native initial context, including the same admitted `operation`
and required capabilities. Declare `contextProviders` or one `createContext`, plus optional browser
`onSuccess`, once on the domain descriptor; factories run after admission. Separate raw and parsed
schema types remain intact; both validators receive the original input. Authentication capabilities
receive trusted headers and response-header callbacks from operation context. Session/admin
admission remains explicit and never fabricates a bearer credential. See the migration guide's
limitations before selecting additional domains. Interactive forms can use `useAppAction`
for common feedback and add their own lifecycle callbacks.

For browser-only commands or rich internal projections, use `browserOperation` under
`packages/saas-server/src/contracts/browser/` and bind with native `implement` under `packages/saas-vinext/src/actions/operations/`.
Register the domain in `browserContractDomains`; no HTTP path or public scope is required.
Use existing Zod input schemas and Zod outputs or native `type<DomainResult>()` for internal outputs;
the latter is type-only and does not validate output at runtime. Matching existing public/admin
procedures should be reused instead. Never publish an HTTP operation merely to generate an Action.
CMS browser operations declare `capability: "cms"`; shared preflight rejects disabled CMS before
identity/quota/provider work. Special raw protocols retain their native boundary.

The public contract joins the selected public root; document generation derives `security: []`
from `auth: "none"`. Hide password recovery from MCP with `hiddenFromMcp()`. A bearer operation
with `scope: null` still requires authentication; that is different from an explicitly public
operation. Run `pnpm generate:clients` after changing its contract.

Business schemas live with their owning module, or the application-owned contract, and import `z` and the keyed validation helpers from
`packages/saas-server/src/contracts/validation.ts`. Reuse these schemas in forms, services and contracts. Every input string
and array needs a domain bound. Wire transforms must have a representable input schema; when a
transform changes the wire type, the generated SDK describes its input, not the transformed value.
Place numeric bounds on the input schema the converter sees rather than only after a transform.

The scope catalog supplies consent, OpenAPI security and MCP filtering. Scope names and operationIds
are published identifiers; keep them stable. For extra state-dependent errors, set
`errorDescriptions: { PRECONDITION_FAILED: "What the caller must resolve." }`; status codes come
from the existing problem catalog.

## Audience

An API key created for a team may only ever act on that team. Every operation therefore declares an
audience alongside its scope: `"account"` for account-level operations (profile, sessions, key
management, creating a team), `"team"` for anything addressing a team through a `teamId` path
parameter, and `"any"` for the few that serve both and narrow their own result. A route that
declares none fails the route-table audit in the API integration tests, so this cannot be forgotten
rather than decided. Like a scope, an audience only ever narrows the credential owner's live
permissions; team permissions are still checked against D1 on every request.

`scope` is required, so it cannot be forgotten. Write `null` only for a read-only operation that
must answer whatever the caller holds. `getCredential` is the one in the template, and the
route-table audit fails any other operation that declares `null`. Everything else names a scope.

A scope reachable only by `"account"` operations is flagged `accountOnly` in the catalog, and a
team key can neither be granted it nor resolve with it. Add a scope and you have to set the flag;
add a team route under an existing account-only scope and the route-table audit fails until you
clear it.

Use `projectApiScopeResources` from `packages/saas-server/src/runtime/operation/scope-summary.ts` for resource/action presentation;
it derives supported actions, audiences and sensitive credential-management metadata from the
public scope catalog. Translate resource ids with the existing UI catalogs. Do not add a scope
merely to fill a read/write cell: write does not imply read, and an absent action is unsupported.
Internal scopes stay in their separate server-only catalog.

API Key services enforce `apiKeys` through `requireApiKeysEnabled()` in
`packages/saas-server/src/modules/api-keys/feature.ts`; transport handlers call the service rather than duplicating the
switch. Feature-off authenticated creation/scope updates use `PRECONDITION_FAILED` (409), and
feature-state read failure uses `SERVICE_UNAVAILABLE` (503). Authorized OAuth list/revoke calls
remain available when disabled, while API Key authentication uses the provider's standard 401
`invalid_token` refusal. Preserve the one-time secret output on create alone when extending the
contract; metadata responses use the public scope enum and never expose a secret or hash.

The declaration also reaches the generated document as `x-audience`, which is how `tools/list`
hides account-level tools from a team-scoped credential. An operation that reaches the document
some other way, without a contract policy, fails closed and is read as `"account"` — so a custom team
route must declare its contract policy to stay visible to team credentials.

## Trusted OAuth client identity

Prefer a stable identity for an integration you intend to trust. A Client ID Metadata Document
(CIMD) uses an HTTPS document URL as the client ID, binds the displayed identity to that domain,
and has no expiring DCR record to renew. An operator-created client is also stable: create it with
the provider's `createClient()` helper and mirror its public metadata in D1 with
`registrationSource: "portal"`. Store and deliver any returned secret through an appropriate
secret-management flow; the D1 mirror is not secret storage.

Keep open dynamic client registration for clients that do not support either stable path. A DCR
client gets a generated ID and a time-limited provider record; approving that exact ID enrolls it
in renewal. Never merge registrations by name, logo, or redirect URI, and never copy verification
between similar registrations: those fields are self-asserted and can be duplicated by another
client. The admin OAuth-apps page therefore presents CIMD and operator-issued clients as preferred
stable sources and dynamic registration as the compatibility fallback.

## Tools follow endpoints

There is no hand-written tool list. Each documented operation becomes one MCP tool named after its
`operationId`, with input and output schemas taken from the document, which is why an operation's
summary and description are agent-facing text rather than decoration. Keep `operationId`s stable:
renaming one renames a tool that clients may already be configured against.

Path, query, and body fields flatten into one argument object, so they must not share a name (nor
claim the reserved `body` argument a non-object request body rides in): derivation refuses such an
operation with an error naming it and the colliding fields, rather than silently dropping the
field. Generation derives the tool surface and throws it away for exactly this reason, so the
collision fails `pnpm build` — and `pnpm run test:integration`, which generates the document too.

## Where to make each change

Each of these files is a deliberate seam, so a fork can add its own surface without editing
anything else.

| File | What it owns |
| --- | --- |
| `apps/<id>/server/contracts.ts` | Select the application's final public/admin/browser domains; all generators consume this graph. |
| `packages/saas-server/src/contracts/{public,admin,browser}/index.ts` | Shared domain presets and native binding metadata; Starter selects the complete roots. |
| `packages/saas-server/src/runtime/http/index.ts` | Mount the generated public router once; `registerCustomRoutes` is for extra non-contract endpoints. |
| `packages/saas-server/src/contracts/public/` | Pure operation contracts: inputs, outputs, HTTP metadata and policy. |
| `packages/saas-server/src/modules/api/schemas/` | Zod request and response schemas for the API routes. |
| `packages/saas-server/src/runtime/operation/scopes.ts` | The scope catalog, its descriptions, and the ceiling applied to self-registered OAuth clients. |
| `packages/saas-server/src/runtime/mcp/tool-overrides.ts` | Rename, re-describe, or hide a derived tool, keyed by `operationId`. |
| `packages/saas-server/src/runtime/mcp/index.ts` | `registerCustomTools`, for agent tools that have no REST equivalent. |
| `apps/<id>/clients/client.config.json` | Application-specific SDK/CLI package identity and version; generated files are derived from it. |
| `apps/starter/config/constants/agent-clients.ts` | The connect-your-agent registry rendered in settings and in the MCP docs page; add or update a client here. |

## Keeping it agent-readable

Write route descriptions for a model that has nothing but the document to go on: what the operation
does, what it changes, and what it returns. Machine responses stay untranslated on purpose — errors
carry stable codes instead of localized prose — so human copy belongs in the message catalogs and
the contract belongs in the schemas.

CLI command groups default to the first tag plus the exact operationId. A contract can override
this with `spec: (operation) => ({ ...operation, "x-cli": { command: ["widgets", "create"] } })`.
Use the same `spec` callback to spread `hiddenFromMcp()` for an operation that should stay REST-only.
