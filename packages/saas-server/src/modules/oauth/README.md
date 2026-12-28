# OAuth application capabilities

Owns API/MCP consent, connected applications, client administration and maintenance. Browser sign-in and sessions belong to [Auth](../identity/auth/README.md). The provider owns protocol/token storage; D1 owns the durable client mirror and explicit verification decision.

| Entry | Responsibility |
| --- | --- |
| [index.ts](index.ts), [contracts.ts](contracts.ts) | Named exports and native consent/grant/admin/maintenance capabilities |
| [ports.ts](ports.ts), [service.ts](service.ts) | Erased Repo/provider dependencies and Service construction |
| [consent.ts](consent.ts) | Consent query, approval and denial behavior |
| [connected-apps.ts](connected-apps.ts) | Grant listing, revocation and shared cap selection |
| [maintenance.ts](maintenance.ts), [registration-mirror.ts](registration-mirror.ts) | Bounded client maintenance and registration bookkeeping |
| [protocol/](protocol/README.md) | Fixed provider options and pure identity/token policy |
| [edge/](edge/README.md) | Worker request/response adapters |
| [OAuth Repo](repository/README.md) | Durable client mirror queries and guarded writes |
| [Storage](storage/README.md) | Canonical client mirror declaration and application schema boundary |
| [tests/](tests/README.md) | Injected policy, provider and bearer behavior |

[Application composition](../../composition/identity/oauth.ts) supplies the native provider, shared [provider options](../../composition/identity/oauth-options.ts) and the mirror Repo over primary D1 within the request/task; bearer composition supplies live principal readers without retaining request identity. [model.ts](model.ts) owns mirror values independently of table types. Protocol validation and existing reserved KV prefixes/TTLs remain provider-owned.

Read [composition and failure guarantees](../../../../../docs/api/oauth-service.md) before changing consent, grant cleanup, pruning or bearer resolution. Actual verification and outstanding runtime acceptance remain in the [architecture task](../../../../../.controller/service-architecture/tasks/oauth.md).
