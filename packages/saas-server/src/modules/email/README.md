# Email

Email owns inbound facts, immutable outbound intent, support conversations, private content,
submission attempts and provider delivery observations. The [communications model](../../../../../docs/communications/email.md)
owns business semantics and acceptance limits. Email never changes feedback, notifications,
account identity, team membership or billing.

[contracts.ts](contracts.ts) is the native capability contract, while [model.ts](model.ts) owns
the persistence-independent email rows and state vocabulary. The [root entry](index.ts) exports
those contracts, `createEmailService` and explicit adapters. There is no initialized service,
default dependency acquisition or legacy forwarding API. A different implementation
can satisfy the same `EmailSender`, `TransactionalEmailSender`, `EmailReader`, `EmailReceiver`,
`EmailDeliveryEvents`, `EmailMaintenance` and `EmailWorker` interfaces. `EmailAdministration`
combines the capabilities used by guarded admin pages and machine routes.

`createEmailService(dependencies): EmailService` consumes an `EmailRepo` plus private object
storage, TTL-bearing retention cursor storage, work wakeups, transport, identity projections,
immutable configuration, local simulation, renderer and a trusted clock. The application selects
the repository implementation and D1 session. [Repo contracts](repository/README.md) own
query and row mapping, while the service retains provider, Queue and R2 ordering.

[Application composition](../../composition/communications/email.ts) supplies current bindings and identity
adapters for each request/task. Team invitation expiry uses the Teams Repo. The Identity Email Repo projections
read only verified recipient email and a unique verified address match; these projections never
authenticate a sender. Web adapters authorize before composing email. Admin API context acquires the
capability after its existing policy guard. Feedback receives only `sendEmail` and
`findEmailRequest`; transactional producers receive their required notice/template method.
Scheduler receives a lazy provider for worker/events/maintenance. No email implementation imports
application, current sessions, framework request state, scheduler jobs or environment bindings.

BetterAuth callbacks receive only the required reset/verification methods of
`TransactionalEmailSender`. Identity issues and validates the native proof; email retains the
original token, operation and absolute expiry and returns void after durable acceptance. The
application supplies Identity's read-only native proof projection to `legacyContentExpiry`;
there is no KV token fallback, proof redemption or auth-server lookup inside email. Retained
queue keys are looked up before reading proof state, including unknown and retired results.

The pure [transactional payload entry](transactional-payload.ts) owns the five bounded payloads,
template protocol values and validation schema. Scheduler reuses it without reaching a server
implementation. [constants.ts](constants.ts) and [rules.ts](rules.ts) are public pure policy
entries for schemas and presentation. Other implementation paths are private; integration
persistence fixtures explicitly inspect claim/attempt facts that business capabilities omit.
The staff-ban integration fixture also uses the real transactional producer mapping over an
injected admission spy, without replacing a global email business module.
MIME parser loading stays inside `worker.parseInboundEmail`, off the HTTP and Worker startup graphs.

A command keeps its original source, key and requestedAt. Retained replay happens before first
admission time/recipient checks; failed reads are never absence. R2 prepared content precedes the
atomic D1 intent. Wakeup failure leaves recoverable durable work. Submission, delivery and local
simulation remain independent. A claimed send has no renewable lease: unknown results cannot
get another send right, and late completion can settle only the same attempt token. Delivery
observations match exact provider ID and recipient. Cleanup first freezes a manifest, then deletes
an array of objects, then retires the original request; the cursor always has a TTL.

[Unit source](tests/service.test.ts) exercises separate clocks/identities and unreadable recovery
using native dependency injection. Other unit cases retain raw byte/parser limits, RFC safety,
transport uncertainty and Routing rejection behavior. Existing D1/R2 integration scenarios
construct local native services with an inert or explicitly supplied test transport and use the
native Repo when they need persistence-level evidence.
