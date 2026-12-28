# Edge cache capabilities

The [public entry](index.ts) exposes [native contracts](contracts.ts), constructors and pure
selectors. `createEdgeHtmlCache` receives a Cache API store, millisecond clock, site/build identity
and zone invalidation capability. It acquires no runtime resources. `createWorkersCachePurger`
receives the runtime purge operation, or `null` where unavailable. There is no initialized default
service or lookup of bindings/configuration inside these implementations.

| Consumer | Capability | Guarantee |
| --- | --- | --- |
| Worker HTML path | `EdgeHtmlCache` | Locale/canonical/auth/flight gate; build-specific synthetic keys; streamed writes through `waitUntil`; visitor policy restored on hits. |
| CMS and admin maintenance | `EdgeHtmlPagePurger` | Known paths deleted locally in bounded batches; tags/prefixes purged across colos; failures reported without rejecting a committed write. |
| CMS writes and retention | `WorkersCachePurger` | Tags deduplicated, length-bounded and chunked sequentially; a failed chunk does not cancel later chunks. |
| Authorized system administration | `WorkersCacheAdministration` | Runtime availability and full-cache purge; full purge retains provider errors for the caller. |

[Application composition](../composition/edge.ts) selects `caches.default`, Workers Caching,
the actual clock and build identity. It supplies a lazy zone adapter from
[Cloudflare composition](../composition/cloudflare.ts); a cache hit does not load the HTTP
client or resolve the zone. Request-bound Cache API/KV/fetch operations are never retained globally.
Only completed zone IDs and failure timestamps survive requests in application-owned state.

```mermaid
flowchart LR
  Worker --> App[application/platform/edge]
  App --> HTML[EdgeHtmlCache]
  App --> Workers[WorkersCachePurger]
  CMS --> Purger[EdgeHtmlPagePurger / WorkersCachePurger]
  HTML --> Ports[cache / clock / build identity / zone capability]
  App -->|lazy on store or purge| Zone[application/platform/cloudflare]
  Zone --> HTTP[Cloudflare HTTP and zone constructors]
```

The Worker uses the separate [startup-safe prefilter entry](prefilter/index.ts) before dynamically
loading application composition. The prefilter, locale gate, age and TTL selectors remain pure
functions. The build manifest preload memo in `assets/critical-preload-links.ts` reads immutable
build artifacts and retains its existing lifetime.

The behavioral model remains [edge caching](../../../../docs/runtime/edge-caching.md): data tags → HTML and
Markdown twins → Workers Caching → warm → delayed repurge. Missing or failed zone discovery keeps
the short HTML TTL. `purgeWorkersCacheAfterWrite` also catches a lazy adapter's acquisition failure.
No page header, locale routing rule, public HTTP operation or trace vocabulary changes.

[HTML tests](edge-html-cache.test.ts) use injected stores, clocks and zone capabilities, covering
header restoration, HEAD, independent graphs, streaming writes, fallback TTL and independent purge
failures. [Workers tests](workers-cache-purge.test.ts) inject adapters and run the real trace helper.
Tests are authored for the current SOURCE-only task; execution and integrated acceptance are
recorded in the authoritative controller task.
