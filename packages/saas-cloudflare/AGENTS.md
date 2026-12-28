# Cloudflare adapters

This package owns D1/KV/Workers Cache adapters, trusted metadata codecs, request read lifetimes and Cloudflare provider I/O. Read the [application composition model](../../docs/development/application-composition/architecture.md), [Worker hot-path rules](../../docs/runtime/worker-hot-path-and-bundle-size.md) before changing its boundaries.

| Need | Owning source |
| --- | --- |
| Compose an independent database consumer | [createDatabaseAccess](src/database/access.ts) takes the consumer's D1 binding and canonical relations. [database/index](src/database/index.ts) projects the selected app into the existing typed API. Factory construction must not acquire a D1 session. |
| Memoize readonly page/bootstrap resources | [request-read-scope](src/runtime/request-read-scope.ts) shares reads within one GET/HEAD invocation and masks inherited reads for mutations. Never preserve sessions or pending binding I/O across requests. |
| Obtain Worker bindings without App Router | [cloudflare-context](src/runtime/cloudflare-context.ts) reads runtime bindings; metadata requires explicitly supplied Worker-normalized headers. Framework header acquisition belongs to saas-vinext. |
| Encode forwarded request.cf values | [cf-context-fields](src/runtime/cf-context-fields.ts) is the single whitelist and codec shared by the Worker and framework adapter. Raw client headers are not trusted metadata. |
| Edge HTML or provider cache behavior | [edge](src/edge/README.md), [providers](src/providers/README.md), [composition](src/composition/README.md). Retain lazy zone acquisition and settled scalar lookup state only. |

Every KV write needs its explicit TTL except a documented closed keyspace. Resource identifiers and database history belong to the app; change no resource identity as part of source relocation. Vinext data-cache integration modules bridge the Worker execution context to the configured KV cache and must not enter a browser graph. Generated Worker binding types are application-owned and never edited manually.
