---
schema: document
description: Notification service composition and publication guarantees
---

# Notification service composition and publication guarantees

> [Module entry](../../packages/saas-server/src/modules/notifications/README.md) · [Domain guidance](README.md)

One domain module owns immutable publications, recipient snapshots and personal read state. Its public contract is [contracts.ts](../../packages/saas-server/src/modules/notifications/contracts.ts) declares the Service API and its Repo, identity and clock dependencies. [NotificationRepo](../../packages/saas-server/src/modules/notifications/repository/contracts.ts) owns storage intentions; shared values come from [model](../../packages/saas-server/src/modules/notifications/model/README.md). Import public values and types from `@xsaas/saas-server/modules/notifications/index.ts`. Internal implementations import their collaborators directly, never their own index.

[createNotificationService](../../packages/saas-server/src/modules/notifications/service.ts) takes all dependencies explicitly and returns `NotificationService`. Construction performs no I/O. Domain consumers receive only the capability they need:

| Capability | Operations | Observable guarantee |
| --- | --- | --- |
| `NotificationAdministration` | `send`, `previewRecipients`, `findByRequest`, `list`, `inspect` | Every call checks the current live administrator and required scope. Publication fixes eligible recipients atomically; preview does not reserve them. |
| `NotificationInbox` | `list`, `countUnread`, `markRead` | Every call resolves the live personal identity. Only published, unexpired personal receipts are visible; marking read preserves the first timestamp. |
| `NotificationPublisher` | `publishUserNotification`, `getNotificationByRequest` | Trusted Feedback contact capability, with a fixed namespace, original contact ID/time and reliable submitter identity. Account content forbids a target. |
| `NotificationMaintenance` | `cleanupExpired` | One bounded receipt-first retention sweep. Supply only to trusted scheduler/maintenance code. |

```ts
const notifications = createNotificationService({
  repo,
  access,
  now: () => new Date(),
});

```

The [Feedback service](../../packages/saas-server/src/modules/feedback/contracts.ts) consumes the `NotificationPublisher` interface for its contact capability. It does not import a notification implementation or a shared publisher instance. [Application feedback composition](../../packages/saas-server/src/composition/communications/feedback.ts) supplies that capability together with Feedback's other explicit dependencies.

## Implementation and composition

- [service.ts](../../packages/saas-server/src/modules/notifications/service.ts) owns publication normalization, replay, time windows, response recovery and administration. [inbox.ts](../../packages/saas-server/src/modules/notifications/inbox.ts) owns personal locale selection and pagination. Neither imports a database, session provider or Cloudflare binding.
- [Repo client](../../packages/saas-server/src/modules/notifications/repository/client.ts) implements `NotificationRepo` using an injected primary-consistent database session. Its `publishAtomically` operation rechecks actor, time, eligibility and capacity while committing the notification and all receipts in one D1 batch. A separate CRUD call per write would violate this port's contract.
- [Application access](../../packages/saas-server/src/composition/communications/notifications-access.ts) adapts browser sessions and bearer principals, retaining the existing live identity and scope checks.
- [Application composition](../../packages/saas-server/src/composition/communications/notifications.ts) acquires the current database session and supplies concrete storage, access and server time. The domain entry exposes Service construction and types; the Repo entry exposes its client and storage contract. Pages/actions use the assembled capability directly. The Worker injects a lazy cleanup callback into the scheduler.
- [rules.ts](../../packages/saas-server/src/modules/notifications/rules.ts) owns normalization, validation errors and cursor encoding; [policy](../../packages/saas-server/src/modules/notifications/policy/README.md) owns shared limits. The same candidate selector in the Repo client serves preview and atomic publication.

```mermaid
flowchart LR
  Feedback[Feedback contact policy] -->|requires| Publisher[NotificationPublisher]
  Service[Notification service implementation] -->|provides| Publisher
  Service -->|requires| Ports[NotificationRepo / NotificationAccess / clock]
  Adapters[Repo client / application access] -->|implement| Ports
  Runtime[Application composition] -->|constructs and injects| Service
  Runtime -->|constructs| Adapters
  Runtime -->|injects publisher| Feedback
```

Arrows describe source dependencies or the labelled composition operation. Runtime adapters know concrete providers; domain consumers know capability contracts. Keep each service within its request/task scope: its database session must never be retained globally. Identity is resolved on each authorized operation, and time comes from the supplied clock. There is no DI container, shared mutable service registry or process-global publisher.

## API binding

The [notification router](../../packages/saas-server/src/runtime/http/admin/routes/notifications.ts) uses native `implement(adminNotificationContract).$context<AdminNotificationContext>()`. Each handler consumes `NotificationAdministration` from its context. The [API App factory](../../packages/saas-server/src/runtime/http/admin/index.ts) accepts explicit `AdminApiDependencies` and mounts routers directly; it does not select concrete providers or export a default app. The [application composition root](../../packages/saas-server/src/composition/admin.ts) supplies the providers and connects the same API instance to lazy MCP. The Worker owns the initialized application; tests can construct separate instances. The [Hono adapter](../../packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.ts) infers required context and creates it after the policy guard. oRPC validates inputs and outputs; services and database sessions remain request-scoped.

HTTP contracts describe transport inputs, results and policy. Service contracts describe domain capabilities; they do not import oRPC. Notification inputs reuse bounded domain schemas, and matching results return directly without identity mappers. Feedback retains its real Date-to-ISO mappers.

```mermaid
flowchart LR
  Worker[Worker entrypoint] -->|initializes once| Root[Application composition]
  Root -->|injects providers| Routes[API App / Hono routes]
  Root -->|injects same API| MCP[Lazy MCP adapter]
  Routes -->|creates per-request context| Router[oRPC handlers]
  Router -->|calls| Capability[NotificationAdministration]
  Root -->|selects| Application[Request service factory]
  Application -->|constructs| Service[NotificationService / D1 / access]
  Service -->|provides| Capability
  Contract[oRPC operation contract] -->|types and validates| Router
```

[Router tests](../../packages/saas-server/src/runtime/http/admin/routes/notifications.test.ts) call native oRPC handlers with injected capabilities and verify separate HTTP request instances, query conversion, null recovery and guard-before-composition. [Transport tests](../../packages/saas-server/src/runtime/http/runtime/contracts/contract-routes.test.ts) cover asynchronous typed context creation and preserve existing validation/error behavior. No public HTTP path, operation ID, scope or schema changed.

## Behavior and verification

Inputs use [bounded schemas](../../packages/saas-server/src/modules/communications/schemas/notification.schema.ts). Timestamps are UTC ISO strings. Cursors are opaque and bound to identity/filter. Publication metadata remains after visibility expiry until retention cleanup. [NotificationErrorCode](../../packages/saas-server/src/modules/notifications/model/contracts.ts) identifies domain failures; authentication also uses `NOT_AUTHORIZED` and `FORBIDDEN`.

An uncertain write may already have committed. Lookup and retry preserve the original namespace, key and normalized command; an unreadable lookup is never treated as absence. Definite storage rejections are discriminated Repo results, mapped to stable domain errors by Service. Unexpected storage failures become a temporary domain failure after original-key recovery. Retained matching requests replay before first-publication time checks; changed commands conflict. The [communications design](notifications.md) owns eligibility, capacity, retention and source semantics.

[Service tests](../../packages/saas-server/src/modules/notifications/tests/service.test.ts) exercise isolated repos/clocks, original-key replay, lost responses and the injected feedback capability without Cloudflare/session mocks. [D1 integration tests](../../tests/integration/notifications.test.ts) verify actual atomicity, eligibility, capacity and personal receipt behavior. [Feedback integration tests](../../tests/integration/feedback-flow.test.ts) inject a local publisher for controlled channel faults.

The root entry deliberately has no `server-only` side effect so browser type imports erase; implementation and application files carry the marker. The [Vinext boundary probe](../../tools/lint/oxlint/architecture/modules/server-boundary.test.ts) checks the actual browser import boundary. [Module governance](../../tools/lint/oxlint/architecture/modules/oxlint.config.json) enforces the public entry and declaration-only contracts; it does not prove semantic substitutability or authorization by itself.
