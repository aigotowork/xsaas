# Feedback service

Feedback owns immutable submissions, the explicit `new` / `handled` decision, and durable contact
intent. Email owns message acceptance and delivery; Notifications owns publication and personal
reading. The [domain model](../../../../../docs/communications/feedback.md) retains the full policy.

Consume runtime services and erased types through [index.ts](index.ts). Exact provided capabilities
are in [contracts.ts](contracts.ts); native submission projections are in [model](model/README.md),
and storage intentions are in the independent [FeedbackRepo](repository/README.md).
`createFeedbackService(dependencies): FeedbackService` has no default
collaborators or global instance. `FeedbackAdministration` and `FeedbackContactService` describe
narrow consumer capabilities without separate modules or extra wrapper factories.

```mermaid
flowchart LR
  Web[Web actions / pages] --> App[application/communications/feedback]
  JSON[POST /api/feedback] --> App
  Admin[Admin API / MCP] --> Provider[Request capability provider]
  Provider --> App
  App --> Service[FeedbackService]
  App --> Repos[D1 Repo / request identity]
  App --> Effects[KV / Turnstile / clock]
  App --> Channels[EmailSender / NotificationPublisher]
  Service --> RepoContract[FeedbackRepo]
  Service --> Effects
  Repos -. implements .-> RepoContract
  Channels -. supplies .-> Service
```

[Application composition](../../composition/communications/feedback.ts) selects the Repo and request capabilities within the
request. Email assembly loads only when a contact needs that channel, so submission does not
initialize email infrastructure. Its access adapter receives the native `AdminIdentity` capability and retains browser
session/bearer admission without copying live role rules. The API App receives a `createFeedback` provider; its stateless native router receives
`FeedbackAdministration` through context after the transport guard. Pages and actions acquire the
same service here. Domain policy never imports application composition, D1, session storage,
flags, captcha validation, or concrete email/notification operations. Shared input schemas stay
in [communications/schemas](../communications/schemas/README.md); the excerpt bound lives there so schema evaluation cannot load server adapters.

Submission adapters read trusted identity once and supply a sanitized IP. Every attempt charges
the shared IP bucket, then the user bucket when signed in. An existing key compares normalized
content and trusted identity before challenge verification. Source stays with the winning insert;
D1's unique key decides concurrent writes. KV/challenge/storage faults fail closed. Acceptance
means durable feedback only and sends no mail or notification.

Every admin operation resolves live access before parsing or business reads. Handling uses one
conditional revision/state update and observes the current winner on a race. An already achieved
state preserves its actor/time even with an old expected revision. The mutation uses a private
loader for its result so `admin:write` does not silently require `admin:read`.

Contact intent fixes the original recipient, channel, actor and server time before channel I/O.
The persisted contact id is the channel request key; emails keep source `{kind: "feedback", id}`
and notifications keep their original feedback/contact binding. Recovery reads the original
channel key first. An unreadable primary never proves absence and cannot authorize another
publication. Accepted evidence survives target cleanup; retired email evidence repairs a lost
local association without recreating content. Target linking and failure recording remain
conditional, so failures cannot downgrade a concurrently accepted contact. Acceptance, target
visibility, feedback handling and user reading are separate facts.

[Injected behavior tests](tests/service.test.ts) cover independent instances, authorization,
replay, outages, revision races, fixed targets, lost responses and retired evidence. The
[real D1 integration scenarios](../../../../../tests/integration/feedback-flow.test.ts) keep session,
KV, uniqueness, CAS and native channel behavior. [Router tests](../../runtime/http/admin/routes/feedback.test.ts)
exercise injected capabilities and Date-to-ISO projection. These behaviors have applicable
[central receiving evidence](../../../../../.controller/service-architecture/tasks/coverage-first-domains.md#复用的中央证据及适用限制);
the original source-only handoff does not describe their current verification status.
