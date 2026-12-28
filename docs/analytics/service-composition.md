---
schema: document
description: Analytics service composition and delivery guarantees
---

# Analytics service composition and delivery guarantees

> [Module entry](../../packages/saas-server/src/modules/analytics/README.md) · [Domain guidance](README.md)

Analytics projects approved business facts into consented, bounded delivery. The business domains remain the source of account, workspace and monetary truth. [Domain model](README.md) and [delivery semantics](architecture.md) describe the retained behavior and unsupported sources.

| Entry | Contract and consumers |
| --- | --- |
| `@xsaas/saas-server/modules/analytics/index.ts` | Browser-safe event/scenario catalog, declared-source coverage selectors, limits, delivery states and safe DTO types. No server factory, bindings or credential reader. |
| `@xsaas/saas-server/modules/analytics/browser/index.ts` | Page, interaction and account-transition policy, plus the single collector's item reporter and readiness subscription. |
| `@xsaas/saas-server/modules/analytics/consent/index.ts` | Existing browser preference state and storage lifecycle; unchanged choice/revision/expiry semantics. |
| `@xsaas/saas-server/modules/analytics/server/index.ts` | [Service contract](../../packages/saas-server/src/modules/analytics/server/contracts.ts), [required ports](../../packages/saas-server/src/modules/analytics/server/ports.ts), service and adapter constructors. Trusted application composition only. |
| `@xsaas/saas-server/modules/analytics/producers/account-workspace/index.ts` | Success-only account/workspace fact projections, authentication binding and explicit login identity; [native contract](../../packages/saas-server/src/modules/analytics/producers/account-workspace/contracts.ts). |
| `@xsaas/saas-server/modules/analytics/producers/commerce/index.ts` | Injected catalog policy, native checkout projection, Stripe source adapter and bounded source recovery; [native contracts](../../packages/saas-server/src/modules/analytics/producers/commerce/contracts.ts). |

`createAnalyticsService(dependencies)` returns contexts, events, delivery and status capabilities. It performs no I/O during construction. Repository, queue, Measurement Protocol transport, configuration, clock, token hash and claim identity are explicit dependencies. Supply each consumer only its required capability. No default instance or compatibility forwarding functions are exported; implementations import their internal collaborators directly.

[Service composition](../../packages/saas-server/src/composition/analytics/service.ts) acquires one primary-consistent D1 session lazily per instance, inside the operation's failure boundary. It supplies committed fact producers without a browser identity reader; native authentication uses this capability and the shared explicit-header lookup. [Browser composition](../../packages/saas-server/src/composition/analytics/index.ts) adds framework cookie and Action session readers to the same service instance. The request/task owns that instance; it must never be retained globally. [Commerce composition](../../packages/saas-server/src/composition/analytics/commerce.ts) supplies the catalog, provider scope, cursor store, lazy read-only source adapter and lazy Stripe provider. Its policy and item lookup do not acquire D1 or Stripe. Browser actions derive from [the canonical context operations](../../packages/saas-server/src/runtime/http/browser/operations/analytics-context.ts); the collector consumes their generated `analytics-context` bindings. Web attribution reads cookies/session only in application composition; REST/MCP services receive explicit attribution and never infer browser context.

The application's [request contract](../../packages/saas-server/src/composition/analytics/contracts.ts) exposes `request.readContext({userId, headers?})`, `request.readAccountWorkspaceAttribution({userId, headers?})` and `request.readActionAttribution()` on that same instance, sharing its `contexts` with `accountWorkspace`. The [reader factory](../../packages/saas-server/src/composition/analytics/request-attribution.ts) requires the context lookup, framework cookie reader and Action session reader. Both low-level methods require trusted `userId: string | null` and never resolve authentication. Explicit native `headers` read only their analytics cookie; they never fall back to App Router state. Without headers they use the framework cookie. The Action method resolves the native session once, refuses bearer sessions and passes cookie-session `userId` or explicit anonymous identity to the low-level reader. Missing context or reader failure yields absent attribution. Neither the domain nor the application exports a global request-reader forwarder.

Declared event category, capabilities, producer locations and scope limitations live in the event catalog. Event, required-scenario and exact-query coverage share that metadata; coverage is independent of deployment configuration or observed GA data. Automatic `session_start` remains a separate tag dependency. Optional steps cannot make required coverage partial.

The browser reporter retains no interaction history. The root collector accepts pricing item reports only for its current consent revision, Measurement ID, ready tag, visible document, approved pricing route and matching locale, then validates the event before queueing it locally. Readiness listeners recheck current card visibility; acceptance never proves remote ingestion. The tag command queue uses the official `IArguments` shape.

BetterAuth hooks project committed registration and first-verification facts with their durable IDs and times. Explicit native logins bind the trusted account first, then project the native session ID and creation time through `accountWorkspace.recordFact`; they do not generate a replacement login identity. `recordLogin` remains the explicit application login capability with injected clock and attempt identity, preserving the occurrence time captured before binding. Registration, enrollment and session refresh never become login facts. These distinctions remain in the single [fact selector](../../packages/saas-server/src/modules/analytics/producers/account-workspace/facts.ts).

```mermaid
flowchart LR
  Entry[Actions / admin / queue / cron] --> App[Application composition]
  App -->|constructs| Service[Analytics service]
  App -->|injects| Adapters[D1 / queue / MP transport]
  Producers[Account-workspace / commerce projections] -->|require| Capabilities[AnalyticsEvents / AnalyticsContexts]
  Service -->|provides| Capabilities
  Service -->|requires| Ports[Repo / transport / queue / config / clock]
  Adapters -->|implement| Ports
  Recovery[Commerce recovery] -->|requires| Sources[Committed source facts / provider / TTL cursors]
```

Arrows express source dependency or the labelled composition operation. Stripe projection accepts its provider operations explicitly; source recovery reads existing facts and does not execute purchases, refunds or Promotion rules.

The D1 context adapter preserves atomic new-token/old-token replacement, revocation tombstones, immutable context lifetimes, trusted account CAS binding and first-write source associations. The outbox adapter preserves unique `(eventName, sourceKey)` winners, atomic claims, token-guarded completion, bounded scans and retention. Its semantic sweep port owns guarded SQL maintenance rather than exposing generic CRUD operations that could split those conditions. The existing pure retry selector remains the one decision rule for lease expiry and delivery.

Post-commit recording isolates repository and queue failures. Delivery checks current consent immediately before transport, preserves original occurrence time and transaction identity, and retains uncertain remote outcomes through retry/exhaustion. A queue message contains only a record ID. Recovery sends one bounded batch before marking it dispatched; a lost wakeup remains recoverable. MP transport keeps manual redirects, timeout and safe credential-free errors. Status uses the existing config summary projection and returns aggregate counts only; the admin page retains its authorization-before-read guard.

Tests use explicit independent dependency graphs in [service tests](../../packages/saas-server/src/modules/analytics/server/tests/service.test.ts), [account producer tests](../../packages/saas-server/src/modules/analytics/producers/account-workspace/producer.test.ts) and [commerce recovery tests](../../packages/saas-server/src/modules/analytics/producers/commerce/tests/recovery.test.ts). [D1 integration scenarios](../../tests/integration/analytics-delivery.test.ts) retain the real atomicity, race, revocation and retention assertions with injected production adapters. Execution and cross-domain integration evidence belong to the [service architecture Task](../../.controller/service-architecture/tasks/analytics.md); source changes alone do not establish runtime or GA ingestion acceptance.
