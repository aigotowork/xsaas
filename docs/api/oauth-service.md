---
schema: document
description: OAuth capability composition and failure guarantees
---

# OAuth capability composition and failure guarantees

> [Module entry](../../packages/saas-server/src/modules/oauth/README.md) · [Domain guidance](README.md)

Execution statements below describe the source revision that supplied this design; current validation belongs to its linked Tasks.

The [native contracts](../../packages/saas-server/src/modules/oauth/contracts.ts) own consent, connected applications, client administration and maintenance. [Required ports](../../packages/saas-server/src/modules/oauth/ports.ts) isolate the provider protocol, the application mirror, verified identity, cache invalidation, clock and authorize URL. [The factory](../../packages/saas-server/src/modules/oauth/service.ts) returns `OAuthService`; callers can depend on `OAuthConsent`, `OAuthGrants`, `OAuthAppAdministration` or `OAuthMaintenance` independently. The root [index](../../packages/saas-server/src/modules/oauth/index.ts) is the named public entry. There is no initialized provider or service, ambient database lookup, session acquisition or application import in domain policy.

The provider owns PKCE/redirect validation, audience/resource/issuer propagation, authorization codes, grant/token storage and DCR leases. D1 owns the durable client identity and explicit verification decision; similar names, redirect URIs and logos never merge client IDs or inherit verification. The provider adapter projects client identity without client secrets. [D1 persistence](../../packages/saas-server/src/modules/oauth/repository/client.ts) owns SQL predicates, guarded cleanup and chunks under the parameter budget. [Application provider options](../../packages/saas-server/src/composition/identity/oauth-options.ts) define the shared endpoint/TTL/PKCE configuration consumed by the Worker and the [provider adapter](../../packages/saas-server/src/composition/identity/oauth-provider.ts). Reserved provider KV prefixes and all TTLs are unchanged.

```mermaid
flowchart LR
  Entrypoints[Pages / actions / admin API / Worker] --> Application[Application composition]
  Application --> Factory[OAuth service]
  Factory --> Ports[Provider / app store / access / cache / clock]
  Adapters[Cloudflare provider / D1 / session / KV adapters] --> Ports
  Identity[Identity cleanup] --> Grants[OAuthGrants]
  Factory --> Grants
  Scheduler[Scheduler] --> Maintenance[OAuthMaintenance]
  Factory --> Maintenance
```

[Application OAuth composition](../../packages/saas-server/src/composition/identity/oauth.ts) creates the service inside the current request/task using a primary-consistent D1 session, explicit provider bindings/options, live verified owner access, grant-cache invalidation and server clock. It captures no principal, D1 session or service at module scope. Cron supplies its original scheduled `Date` through the clock closure and creates maintenance only after claiming the cadence. [Browser admin grant management](../../packages/saas-server/src/modules/administration/admin-oauth-grants/index.ts) has a separate declared capability and injected admin/verified-identity checks.

Browser identity comes from [Better Auth](../../packages/saas-server/src/composition/identity/auth-server.ts) and its D1 sessions through `utils/auth`.
Google, GitHub and configured OIDC sign-in/linking use the native auth client and `/api/auth`
gateway; the former Google SSO protocol, callback and configuration entrypoints are removed.
This module remains the Cloudflare authorization server for API/MCP clients. Its grant snapshots
are bounded machine-credential caches, not browser sessions; they never read legacy KV sessions.

`BearerPrincipalResolver` is the required native callback from validated provider props to the current principal or `null`; state failures propagate. [Bearer composition](../../packages/saas-server/src/composition/identity/oauth-bearer.ts) selects live API-key revalidation and the existing OAuth grant generation/TTL cache. Public/Admin application roots supply the callback to their authentication middleware and lazy MCP, sharing one API and resolver within each graph. The Worker supplies it explicitly to the admin OpenAPI bearer door alongside `AdminIdentity`. Transports never import application composition or select fallback credentials; inherited API-key principals are still revalidated before each API dispatch. No request identity is retained by the resolver.

The grant cache requires `createIdentity: () => SessionIdentityReader`, supplied by
`createApplicationSessionIdentityReader` from the Identity application. It creates one reader only
after a cache miss, then uses its current D1 user/team projection. A cache hit does not construct a
reader; retaining the resolver across requests therefore retains no D1 session or browser identity.

Live API-key revalidation receives `{principal,identity}` from the bearer composition; its reader is
created only when that branch runs. The [external-token adapter](../../packages/saas-server/src/modules/oauth/edge/external-token.ts) requires
`{token,getApiKeyPrincipal}`. The Worker supplies the lookup callback with `{secret,identity}` per
request. Only a current live key proceeds to the owner read; API-key admission does not list teams
or provision a personal workspace. No reader is captured by either transport graph.

## Preserved operations and failure rules

| Scenario | Policy and ownership |
| --- | --- |
| Render or deny consent | Provider reparses the original query. Read mirror/client independently; neither path mirrors a client. Public/admin scope clamps remain separate. Only caller-proven live admin status can widen admin consent. |
| Approve | Reparse at the action, then mirror the approved identity and compute the same cap selector used by the warning. Mint with the original request, user ID, consent name and trusted clock. Only after a durable mint, revoke replaced/overflow grants; every cleanup failure is caught individually. |
| Verify | Ensure a missing row, leave an existing approval timestamp untouched until the explicit verification write; verification remains an admin decision. |
| List connected applications | At most five provider pages of 100 grants. Join names from D1 after provider client expiry; preserve original consent metadata time/name and provider creation-time fallback. |
| Revoke | Scope provider deletion to user ID, then invalidate that grant's cache. Another user's grant is a no-op. Every grant cleanup uses the shared width of five. Demotion filters internal scopes; account suspension revokes all grants through the same capability. |
| Delete client | Finish provider cascade before removing the mirror. A failed cascade leaves a visible retry target. |
| Renew verified DCR | Select only due DCR mirrors, correct legacy CIMD source before provider I/O, count renewed/missing/failed separately, stamp every attempted row so dead records cannot starve later pages. |
| Prune | Provider GC remains bounded. DCR deletion requires an actually missing provider lookup; an unreadable lookup never proves absence. Guarded SQL lets verification win. CIMD pruning uses approval inactivity beyond maximum grant retention, rechecking source/verification/time in the delete; retention disabled by configuration remains disabled. |

[Edge adapters](../../packages/saas-server/src/modules/oauth/edge/index.ts) retain request/response behavior: issuance charging before the provider; digest-only token identity; RFC 7009 revocation bypass; soft limiter failure; anonymous rejection headers; DCR response cloning and `waitUntil`. The Worker keeps these adapters and D1 mirroring behind dynamic imports. Registration mirroring remains bookkeeping: its failure cannot turn provider success into failure.

## Verification scope

[Injected service tests](../../packages/saas-server/src/modules/oauth/tests/service.test.ts) cover independent identities/providers/stores/clocks, guard ordering, original PKCE/resource/issuer/time propagation, mint-before-cleanup, cleanup failure, cache ordering, demotion fan-out, attempted-renewal stamping and uncertain lookup/cascade failures. [Consent tests](../../packages/saas-server/src/modules/oauth/tests/consent.test.ts) preserve the query/approval/verification distinctions without global business mocks. Cap, token-classification and KV audit assertions are retained. [Native admin router tests](../../packages/saas-server/src/runtime/http/admin/routes/oauth-apps.test.ts) substitute only the capability and retain pagination/404 behavior. Existing provider/storage/throttling/MCP and shared identity scenarios are migrated to explicit factories.

[Native bearer tests](../../packages/saas-server/src/modules/oauth/tests/bearer-props.test.ts) inject current credential readers and retain repeated API-key revalidation, exact grant identity/scopes and authoritative error propagation. Bearer transport test sources cover middleware instance isolation and inherited revalidation, MCP HTTP/auth-context/ALS propagation, 401/403/503 refusals and unadvertised admin responses. Public/Admin composition tests retain provider laziness and verify that concurrent lazy MCP initialization shares the API's resolver without retaining a principal.

This SOURCE revision has not executed tests, lint, type checks, D1, build, browser or real provider requests. Integration with the independently owned AdminIdentity and scheduler changes, plus runtime verification, belongs to the controller's unified validation window. The authoritative [Task](../../.controller/service-architecture/tasks/oauth.md) records the exact pending commands and shared contributions.
