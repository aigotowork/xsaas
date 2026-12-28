# Cloudflare HTTP and zone purge

[The public entry](index.ts) exposes [contracts](contracts.ts), the existing HTTP client constructor
and `createCloudflareZonePurge`. The HTTP implementation remains in
[cloudflare-api.ts](cloudflare-api.ts). It takes a credential, an explicit fetch implementation
and an optional API base URL. It preserves authenticated requests, pagination and structured
`CloudflareApiError` failures without a custom error class. No global client/configuration getter
or initialized provider is exported.

Zone lookup and purge receive an HTTP client (or `null` without credentials), explicit account/zone
configuration, hostname, KV capability, millisecond clock and lookup state. A configured zone wins;
otherwise completed state, KV and the Workers domains API are consulted in order. KV writes carry
the existing one-day TTL. KV faults fall back to HTTP; failed lookups return `null` and wait the
existing minute before retrying. Full/tag/prefix purge provider failures still reject, while the
Edge HTML and post-commit Workers capabilities retain their own non-throwing outcome policy.

[Application composition](../composition/cloudflare.ts) owns platform configuration, fetch and
KV adapters. Only completed scalar zone IDs and failure timestamps persist per isolate, scoped to
the account/credential. Pending KV/fetch promises and request-bound clients never do. Concurrent
cold requests may independently resolve a zone rather than sharing another request's I/O.

[Zone tests](zone-purge.test.ts) use explicit client/KV/clock/state dependencies and fake HTTP
responses. [HTTP tests](cloudflare-api.test.ts) cover authenticated requests, structured errors
and pagination. No provider calls or tests run in the current SOURCE-only task.
