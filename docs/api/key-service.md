---
schema: document
description: API key service and lifecycle boundaries
---

# API key service and lifecycle boundaries

> [Module entry](../../packages/saas-server/src/modules/api-keys/README.md) · [Domain guidance](README.md)

[The native contract](../../packages/saas-server/src/modules/api-keys/contracts.ts) and [policy](../../packages/saas-server/src/modules/api-keys/api-keys.ts) owns issuance, capacity, public/internal catalog separation, scope replacement
and owner/team management. [feature.ts](../../packages/saas-server/src/modules/api-keys/feature.ts) owns feature admission; the typed runtime state is
`getRuntimeFeatures().apiKeys`. It inherits `FEATURE_API_KEYS_ENABLED=true` and the existing durable,
revisioned feature overrides. Disabled creation or scope replacement returns `PRECONDITION_FAILED`;
feature-state failure returns `SERVICE_UNAVAILABLE`. Browser/OAuth listing and revocation remain
available for recovery. Feature-off does not permanently revoke a key.

[The credential resolver](../../packages/saas-cloudflare/src/runtime/kv-api-key.ts) reads primary D1 feature state, key state and
current owner on every admission. Existing KV snapshots are never read or written for authorization.
Committed revocations, scope changes, audience, expiry and account availability apply to authentication
that starts after the commit. Previously admitted work may finish; this is not cancellation of
in-flight requests. The legacy KV deletion functions only clean entries written by older releases;
their failure cannot fail a committed mutation or restore access.

Disabled API Key authentication returns `401 invalid_token`, including the production OAuth provider
door. Storage failure is a retryable `503`, mapped through the provider's `ExternalTokenError` before
API/MCP dispatch. Cookie and OAuth authentication remain independent of the API Key switch.
Provider props are revalidated before use; MCP admits each HTTP request outside its server factory,
reuses that admission while building the server, and refreshes the key at every tool dispatch.

An admission reads feature overrides, one key and one owner; no KV permission snapshot, team listing
or personal-workspace provisioning occurs. Provider validation followed by props admission repeats
those bounded reads; an MCP tool dispatch performs another admission. Team hints are empty on initial
bearer authentication and are not authorization. Business services still check current D1 team
membership and role. This trades additional primary reads for immediate authorization changes; no
performance benchmark is claimed. A key may issue only a scope subset, and a finite API-key parent
may not issue an unbounded or later-expiring child. Owner and team audience are immutable.

[audit-contracts.ts](../../packages/saas-server/src/modules/api-keys/audit-contracts.ts) is the single pure declaration home for `ApiKeyAuditActor`,
`ApiKeyAuditEventInput` and their protocol limits.
[The event schema](../../packages/saas-server/src/modules/api-keys/storage/api-key-events-schema.ts) retains identity, actor, scope delta, reason and
non-sensitive display metadata without user/key/team foreign keys. It never stores a secret or hash.
Creation and scope replacement write the event and key change in one D1 batch. Bulk cleanup batches
the event and revocation stamp before physical deletion; a failed deletion leaves an already revoked
key for retry. Each selected key gets a distinct immutable event ID. Expiry is time-derived and is
recorded when retention removes the row, rather than scheduling an event at the exact expiry instant.

Authorized callers receive `ApiKeyMaintenance` and call `deleteApiKeysByIds({ids, actor})`; browser users and bearer keys are identified
at the shared owner service, platform callers supply their current admin actor and reason, and
scheduler/cleanup callers default to `system`. Audit records survive physical key/account deletion.
No audit retention period is introduced. Event writes are append-only; ordinary metadata lists still
exclude removed credentials. History consumers query the event projection.

Focused real D1/KV and production admission coverage lives in
`tests/integration/api-key-{service,resolver,admission}.test.ts`; local service tests and feature
selection/runtime tests cover bounded helpers and failure selection. Exact migration review and
verification commands belong to the [foundation task](../../.controller/api-keys/tasks/foundation.md).


## Explicit composition

Import capabilities and safe types through `@xsaas/saas-server/modules/api-keys/index.ts`. Browser/table schemas import protocol
constants from the pure `@xsaas/saas-server/modules/api-keys/audit-contracts.ts` entry; this avoids loading server adapters through
a schema dependency. The primary credential resolver uses the narrow `feature.ts` policy entry. `createApiKeyService(dependencies)`
returns owner issuance/list/scope/revocation methods. `createApiKeyMaintenance({repo,now,deleteCache})`
returns trusted guarded deletion. `createApiKeyFeaturePolicy({readEnabled})` supplies the uncached
feature decision; storage failure is still 503 and never restores a default. No legacy named service
functions or initialized default instances remain.

[ports.ts](../../packages/saas-server/src/modules/api-keys/ports.ts) isolates live identity/audience/team checks, feature
admission, generation, clock and cache effects; the [Repo contracts](../../packages/saas-server/src/modules/api-keys/repository/contracts.ts) own semantic key storage.
[D1 storage](../../packages/saas-server/src/modules/api-keys/repository/client.ts) retains the capacity
conditional INSERT plus audit batch and the scope-change plus audit batch. [Deletion storage](../../packages/saas-server/src/modules/api-keys/repository/deletion.ts)
stamps/audits each bounded chunk before physical deletion; the service attempts later chunks after
failure and purges legacy KV only for rows actually deleted. The audit timestamp comes from the
injected trusted clock; the actor is the real user or API-key principal. Issuance retains its
creation/capacity instant before secret generation and acquires audit time after generation. Secrets/hash stay out of
list/history contracts. Audience narrowing, public/internal separation and parent scope/lifetime
limits remain in policy; no create idempotency promise is added.

The shared liveness predicate and customer-catalog SQL are intentional persistence helpers; they
do not select storage or authenticate callers. Pure expiry conversion receives an explicit `now`.
[Application composition](../../packages/saas-server/src/composition/identity/index.ts) selects the primary D1 adapters and current
platform collaborators inside the request or task. The public oRPC router consumes `ApiKeyService`
through request context after its guard. Staff key work lives under
[account administration](../../packages/saas-server/src/modules/account/administration/README.md). Scheduler retention receives only
`ApiKeyMaintenance`, preserving its original dead-at cutoff independently from wall-clock audit/update time.

[Injected service tests](../../packages/saas-server/src/modules/api-keys/tests/service.test.ts) verify anonymous denial, real owner/time/actor,
feature-off recovery, parent expiry, team authority and post-commit cache failure without mocking
global business functions. Existing feature, liveness and bounded deletion tests use explicit
collaborators. Execution status belongs to the original identity Task, not this native guide.

The platform admission functions require a narrow user reader:
`getApiKeyPrincipal({secret,identity})` and `revalidateApiKeyPrincipal({principal,identity})`,
where `identity` is `Pick<SessionIdentityReader,"getUserFromDB">`. Application composition supplies
the reader per invocation. No default getter, team listing or workspace provisioning is permitted
on this path. OAuth grant cache rebuilds separately require `createIdentity` and construct it only
on a cache miss. Legacy cache deletion and all existing KV TTLs remain unchanged.

Native `ApiKeySummary`/`PublicApiKeySummary` and staff projections retain `Date` values for server
and RSC consumers. REST and generated Action schemas own ISO timestamp serialization at their
wire boundary; clients consume that generated protocol rather than treating an ISO string as a
native `Date`. The redesigned creation, secret reveal, ledger and scope editor remain intact.

`ApiKeyFeatureAvailability` preserves `enabled | disabled | unavailable`. The request-cached runtime
projection is application-owned (`application/identity/api-key-availability.ts`); it never selects
runtime resources in this native library. Failed configuration reads remain unavailable with retry,
not disabled. Listing/revocation remain usable for recovery; new grants require enabled admission.
Staff's native `getAdminApiKeyFeatureState` likewise returns those three states without a browser
guard; its consumers still authorize their actual account/credential operation separately.
