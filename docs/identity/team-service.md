---
schema: document
description: Team service composition and mutation guarantees
---

# Team service composition and mutation guarantees

> [Module entry](../../packages/saas-server/src/modules/teams/README.md) · [Domain guidance](README.md)

Execution statements below describe the source revision that supplied this design; current validation belongs to its linked Tasks.

Teams owns shared tenant creation, live member/role views, invitations, member removal and tenant
renaming. The [native contracts](../../packages/saas-server/src/modules/teams/contracts.ts) are the replaceable application boundary. Import
services and their types from `@xsaas/saas-server/modules/teams/index.ts`; construction selects no database, identity or provider.
[Application composition](../../packages/saas-server/src/composition/teams/index.ts) selects production collaborators per request.

| Entry | Responsibility | Trusted boundary |
| --- | --- | --- |
| `createTeamService(dependencies): TeamService` | Verified caller's team, member, role and invitation operations | Access resolves live permissions and credential audience for each operation. `getTeamBySlug` is a trusted lookup used inside the page guard, not an authorization decision. |
| `createTeamAdministration(dependencies): TeamAdministration` | Staff/member-authorized rename, protected removal and bounded custom-role naming | Caller supplies the staff or member guard; permanent personal ownership and system-owner removal protection remain inside the operation. |
| `createTeamSelection(dependencies): TeamSelection` | Browser selected-workspace updates | A real cookie guard precedes live membership and the required Identity session lifecycle write. Selection never grants authorization. |
| `@xsaas/saas-server/modules/teams/subscriptions/index.ts` | Existing team checkout, trial setup/completion, plan/add-on changes, cancellation, payment recovery and portal commands | Required live access, semantic team reads, lazy provider, discount admission, trial and billing collaborators. No default runtime or transport dependency. |
| `@xsaas/saas-server/modules/teams/trials/index.ts` | Independent trial completion and retained-attempt recovery | Authorized billing action or trusted maintenance only; explicit reservation store, billing/provider capability and clock. |
| `@xsaas/saas-server/modules/teams/policy/index.ts` | Permission filtering, active membership lifetime, normalized account email and localized role labels | Pure value rules; safe for browser consumers. |
| `@xsaas/saas-server/modules/teams/tokens/index.ts` | CSPRNG invitation token and one-way hash | Raw bearer tokens are never stored or returned in a listing. |
| `@xsaas/saas-server/modules/teams/repository/index.ts` | Semantic persistence, atomic graphs and shared query builders | Service imports only its interface; Repo/admin-inspection consumers use native queries, which do not authorize. |

[Service contracts](../../packages/saas-server/src/modules/teams/contracts.ts) separate access, the unique [TeamRepo](../../packages/saas-server/src/modules/teams/repository/contracts.ts) dependency, seat policy, email/address/locale collaborators,
post-commit effects, clock and token/ID generation. The Repo receives the current primary
session. Creation and invitation acceptance/reactivation each retain their original conditional SQL
and atomic D1 batch; the repository contract never decomposes those graphs into independent CRUD writes.
Only proven unique collisions become collision results. An unknown storage outcome propagates.

Invitation responses remain non-revealing. Blocked addresses acquire neither token nor row/email;
seat collisions never send the losing request's token. Pending invitation PII is not queried without
invite permission. ID acceptance scopes its read to the verified email; token acceptance hashes the
bearer. Role assignment uses live membership and cannot grant absent privileges. Personal/shared
meaning remains in [the workspace model](workspaces.md).

Rename keeps the slug and commits before follow-ups. Stripe name sync, queue refresh and the acting
user's bearer projection invalidation each catch their own failure. Browser sessions read live D1;
the required Identity session lifecycle supplies invalidation per request. Other mutation effects
preserve their original failure/order policy. Application composition retains request-scoped read caching without caching
mutation results or retaining a database/principal globally.

The Stripe trial adapter requires explicit `TeamSubscriptionEffects` from application composition.
Legacy subscription reconciliation awaits the bearer refresh enqueue after its durable snapshot;
enqueue failure propagates and leaves a recorded trial reservation available for recovery. It does not
share rename's independent best-effort effect policy.

Subscription commands keep the original financial order: read admission before applying the new
checkout gate; verify a linked provider receipt before replay; settle the recorded predecessor
before new admission; persist the provider link before claiming the slot and reconciling. Losers
retain the original cleanup/winner convergence. Trial completion delegates to the retained-attempt
service without a new eligibility precheck. Plan/add-on changes still require paid access, and
immediate cancellation preserves pending revenue. The old Action and flat command bodies are removed.

`TeamOperationContext` groups the native service and a required trusted attribution reader;
`WorkspaceOperationContext` adds selection. Application composition supplies one service per group
and resolves the verified actor only when attribution is requested. Billing/catalog can reuse the
attribution reader without constructing a team service. Transport handlers choose no default runtime.

```mermaid
flowchart LR
  Entrypoint[Actions / RSC / REST] --> Composition[Application composition]
  Composition --> Teams[TeamService / TeamAdministration]
  Teams --> Access[Live access]
  Teams --> Store[Semantic atomic store]
  Teams --> Collaborators[Billing / email / effects / clock]
  D1[D1 adapter] --> Store
  Composition --> D1
```

[Native injection tests](../../packages/saas-server/src/modules/teams/tests/service.test.ts), [PII gating tests](../../packages/saas-server/src/modules/teams/tests/members.test.ts),
[trial tests](../../packages/saas-server/src/modules/teams/trials/tests/service.test.ts) and existing real-D1 suites cover the intended boundaries.
The [subscription suite](../../packages/saas-server/src/modules/teams/subscriptions/tests/service.test.ts),
[selection suite](../../packages/saas-server/src/modules/teams/tests/selection.test.ts) and
[application effects suite](../../packages/saas-server/src/composition/teams/subscriptions.test.ts) retain the late Action rollout's behavior.
This SOURCE change has not run any checks; the original architecture Task records pending commands
and integration ownership. There is no default service instance or compatibility forwarding export.
