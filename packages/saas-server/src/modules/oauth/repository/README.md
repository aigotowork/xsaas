# OAuth mirror persistence

[contracts.ts](contracts.ts) is the sole `OAuthAppRepo` declaration. [client.ts](client.ts) implements it over the injected request/task D1 session; [index.ts](index.ts) exposes the factory and contract.

The mirror preserves client-ID identity, explicit verification and bounded renewal/retention queries. Chunk writes retain first-error propagation while attempting later chunks. Deletion rechecks source, verification and applicable inactivity cutoff so concurrent approval or verification survives cleanup. Legacy CIMD source repair remains an idempotent storage mapping.

[OAuth Service](../README.md) owns consent, grant caps, provider-before-mirror deletion and failure handling. [Application](../../../composition/identity/oauth.ts) selects this Repo and the native Cloudflare provider. Token/grant KV storage, protocol validation, reserved prefixes and TTLs remain provider-owned.
