# Account administration

[contracts.ts](contracts.ts) is the native contract for safe user projections, role changes,
suspension/history, registration blocklist management, staff credential inspection and API Keys.
[ports.ts](ports.ts) requires erased [Account Repo](../repository/README.md) interfaces and external effects. The module's
[index](index.ts) exports named domain contracts and Service factories; it exports
no initialized services or compatibility functions at the removed `src/lib/admin/*.ts` locations.

| Capability | Authority and retained behavior |
| --- | --- |
| `UserAdministration` | Trusted browser/API guard precedes use. Promotion refuses a banned account; durable demotion precedes independent internal-key/OAuth revocation, then session refresh. |
| `AccountBanAdministration` | Trusted staff caller supplies the actual actor. Ban refuses self/admin targets. The conditional ban flip decides event/notice ownership. Repeated ban repairs every cleanup step without another event/notice. Unban restores access only. |
| `BlockedEmailAdministration` | Trusted guard precedes use. Pattern parsing is shared, duplicate patterns conflict, previews and writes share normalization, adding a pattern never bans existing users. |
| `AdminApiKeyAdministration` | Internal issuance/list/revoke and customer inspection/revoke require a live browser admin. Internal creation stays cookie-only and uses the internal catalog. Trusted demotion cleanup carries no browser guard. Customer reads/revoke use the public catalog predicate. |
| `UserCredentialAdministration` | Existing admin checks remain before overview, grant revoke and team removal. Customer-key revoke delegates to its stricter live-browser capability. Overview reads OAuth exactly once. |

Repo contracts describe semantic reads/writes, not ORM builders. Application selects persistence
factories over the current primary session. Profile, key and audit writes retain their existing atomic batches and parameter budgets.
The ban Repo retains the original conditional transition then append-only event sequence; this
refactor adds no transaction or storage migration. Notice finalization is a separate best-effort
write after acceptance, retaining `queue-failed` and leaving `noticeQueuedAt` unset after rejection.

Ban cleanup runs after the durable write: keys, OAuth grants, outstanding invitations and owned-team
subscriptions each have independent failure handling; sessions are deleted next, principal caches
purged after revocation, notice accepted last. Only system-owner memberships affect billing. The
original ban event's id/time are the email operation key/requestedAt; no retry fabricates these
facts. The mailer input has no internal-reason field. Repeat bans return the stored ban stamp.

Cross-domain capabilities are explicit: `OAuthGrants`, `TransactionalEmailSender`,
`TeamAdministration`, the consumer's `AccountBanBilling` and session/cache effects. Team membership
removal and custom role-name resolution remain Teams policy; credential Repo returns raw membership facts. The application supplies
`TeamBillingAdministration` and Scheduler cancellation retries; Identity introduces no billing fact.
AdminIdentity owns the live-admin predicate; the application exports
`requireApplicationLiveBrowserAdmin()` as the single composition guard for browser staff work.
`getAdminApiKeyFeatureState()` is an intentionally unguarded enabled/disabled/unavailable projection;
other staff methods retain their guards.

[Application composition](../../../composition/identity/index.ts) constructs only request/task resources.
Admin API users/blocklist routers receive the required capabilities through typed oRPC context
after their existing scope/live-role guard. Pages/actions keep their existing browser guards.
Services never import application code. Public API and MCP share the application-owned API graph;
no request database or principal is retained by that graph.

```mermaid
flowchart LR
  Doors[Pages / actions / REST / MCP] -->|authorized calls| Contracts[Native account capabilities]
  Policy[Account administration policy] -->|requires| Ports[Repo contracts / identity / clock / external capabilities]
  Adapters[Repo / platform / domain capabilities] -->|implement| Ports
  Application[Application composition] -->|supplies| Policy
  Application -->|selects| Adapters
```

[Injected ban tests](tests/ban.test.ts) cover durable-first ordering, repeated cleanup, original
notice id/time, private-reason exclusion and independent failures. Staff key/role tests retain
policy and real SQLite projection coverage through explicit adapters. Real D1/KV suites remain in
`tests/integration`. Current scoped verification is recorded in the
[Repo rollout task](../../../../../../.controller/engineering-governance/tasks/repo-identity.md).
