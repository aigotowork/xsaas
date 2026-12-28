---
scope: Private administration screen reads
status: active
owner: saas-server administration
related: [../README.md, ../../../contracts/browser/admin-console-reads.ts, ../../../composition/admin/console-reads.ts]
last_updated: 2026-11-07
---

# Administration screen reads

[console-read-procedures.ts](console-read-procedures.ts) binds missing native screen reads to the [browser contract](../../../contracts/browser/admin-console-reads.ts). [console-read-views.ts](../schemas/console-read-views.ts) owns bounded inputs and native screen DTOs. [The provider](../../../composition/admin/console-reads.ts) selects existing application services; the browser domain root registers the contract, router and provider once. Screens consume `browserActionClient` from `@xsaas/app/generated/browser/client.ts`. These native reads declare `browserAction: false` to omit the extra envelope wrappers; RPC, live-admin admission and framework Actions remain selected.

`AdminConsoleReadContext` contains `operation` and `consoleReads`. `AdminConsoleReadCapabilities` exposes named, narrow native readers. The nested object preserves lazy service construction when transport spreads the top-level context. Instances live only for that invocation. Procedures import no application factories. Both the transport guard and native operation middleware enforce admission; the provider runs inside the admitted cookie-session and request-transport scopes so downstream service guards retain live identity and role checks.

Every operation requires a live administrator; CMS reads also require the existing CMS capability. Inputs reuse domain validators and selected-app locale/navigation enums. Native `type<T>()` outputs preserve Date, undefined, Map and Set via oRPC serialization and provide compile-time typing, not runtime output validation. Safe credential summaries, analytics status, resource links and redacted configuration diagnostics come directly from their native readers. The provider never reads raw environment/configuration or authentication tokens for a response.

User detail, authentication methods, identity diagnostics, ban state and credentials retain separate failure boundaries. Authentication methods and diagnostics derive the authoritative passkey count and email on the server. Team sections retain their native truncation facts. Optional override reads may fail without hiding static configuration diagnostics; Stripe identity discovery is explicitly selected. Database metadata uses the requested catalog locale. Queue previews keep the existing table projection without the raw body. SEO directory/detail reads reuse their canonical composition, rules use one supplied basis, and sitemap counts cover the whole basis while entries respect the native display ceiling. Feedback reads retain native Dates rather than the separate bearer API's ISO projection.

Existing session, CMS collection/editor/media/tag-list, native mail and notification reads remain in their canonical domains. Do not duplicate them here. Mail's native timestamps are already ISO strings; its existing native output schemas also retain conversation/body-state data. Admin GET contracts opt into cookie RPC through the canonical browser policy selector while their bearer scopes remain intact.

[Procedure tests](console-read-procedures.test.ts) cover rejected admission, CMS capability ordering, bounded queries, authoritative identity facts, configuration recovery/redaction, fresh CMS data, truncation, native wire values and pre-provider HTTP rejection. [Provider tests](../../../composition/admin/console-reads.test.ts) cover laziness across context spread and request isolation. Authored tests are not a claimed pass; run the affected files per root [AGENTS](../../../../../../AGENTS.md#check-scope-and-ownership).
