# Email Repo

The [contract](contracts.ts) expresses Email's persistence operations; [client.ts](client.ts)
implements them over an application-supplied primary D1 session. The service consumes only the
type contract. Stored rows map to the pure [Email model](../model.ts).

Outbound acceptance commits the message and immutable request together, including any new or
updated conversation. A send claim uses one D1 batch so the conditional message claim and winning
attempt row cannot diverge. Attempt completion, provider event projection, inbound generation
commit, and metadata retirement each retain their existing atomic batches.

The Repo owns SQL predicates and projections. Email service code owns calls to the provider,
Queue, R2 and retention cursor, including their ordering. In particular, inbound bytes are
stored before D1 acceptance, parser generations are committed before their R2 objects become
visible in reads, and content purge freezes its manifest before object deletion and final D1
retirement.
