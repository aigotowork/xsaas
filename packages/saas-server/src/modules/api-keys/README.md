# API key foundation

Owns key issuance, scope changes, listing, revocation and bounded retention. [model.ts](model.ts) owns safe credential values; SQL has one home in the Repo. Callers consume native `ApiKeyService` or `ApiKeyMaintenance` from [index.ts](index.ts); application composition supplies live authority, storage, feature state, clock and cache effects.

| Entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts), [audit-contracts.ts](audit-contracts.ts) | Service, availability and audit declarations |
| [ports.ts](ports.ts) | Required identity, Repo, generation, time and effect dependencies |
| [api-keys.ts](api-keys.ts) | Customer key operations and admission |
| [delete-api-keys.ts](delete-api-keys.ts) | Bounded audited deletion and cleanup |
| [feature.ts](feature.ts) | Enabled/disabled/unavailable admission policy |
| [model.ts](model.ts), [rules.ts](rules.ts) | Credential values, expiry and audience policy |
| [format.ts](format.ts) | Pure secret generation, checksum/prefix validation and display helpers |
| [API key Repo](repository/README.md) | SQL liveness, capacity, audit, current authority and deletion |
| [Storage](storage/README.md) | Canonical credential and audit declarations selected by application schema |
| [tests/](tests/README.md) | Injected service, policy and deletion behavior |

[Identity composition](../../composition/identity/index.ts) constructs request/task capabilities. Staff operations belong to [account administration](../account/administration/README.md). Listing and revocation remain recovery paths when issuance is disabled; unavailable configuration does not restore a default.

Startup, browser and Node consumers import `@xsaas/saas-server/modules/api-keys/format.ts` directly to avoid loading server adapters through the root entry.

Read [service and lifecycle boundaries](../../../../../docs/api/key-service.md) for audit ordering, liveness, narrow principal readers and native Date versus transport ISO timestamps; [key-system guidance](../../../../../docs/api/key-system.md) for the product surface. Actual foundation evidence remains in its [task](../../../../../.controller/api-keys/tasks/foundation.md).
