# Administrator system maintenance

[AdminSystemActions](contracts.ts) groups the existing page-KV, HTML, Workers CDN, Cloudflare zone,
CMS and search commands. [The factory](service.ts) receives the required capabilities declared in
[ports](ports.ts); it imports no platform globals or concrete CMS/Edge services.
[Application assembly](../../../composition/admin/system.ts) selects native CMS, Edge, Cloudflare and
complete public-page inventory providers. It runs inside the already authorized request.

The browser action and internal oRPC routers call the same injected capability. Authorization stays
at their existing boundaries. Internal API policy runs before input validation and domain-provider
construction. Each request obtains its own service; no default instance or compatibility forwarder exists.

Page-KV cleanup walks only the existing Vinext/Markdown prefixes. Its [KV adapter](adapters.ts)
pages sequentially and bounds deletion fan-out. HTML cleanup retains locale-free paths, root-prefix
purging, static-route fallback on inventory failure, original counts and cross-colo expiry warnings.
Zone configuration and Workers availability retain their distinct precondition refusals.

CMS providers retain rebuild atomicity and KV-before-edge invalidation. The service preserves
post-commit partial outcomes, both warning notes and retry copy. [Presentation helpers](presentation.ts)
translate only browser feedback; REST/MCP messages, provider details, counts and purge IDs retain
machine semantics. Purges are never retried implicitly.

[Native tests](tests/service.test.ts) exercise separate providers, preconditions, rebuild/invalidation
ordering, partial outcomes and localization. [Application tests](../system-actions.test.ts) retain
real cache-key/path, fallback, locale and action-response coverage. All execution evidence belongs
to the controller's current verification window.
