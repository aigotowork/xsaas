---
scope: Private staff finance reads
status: active
owner: Billing
related: [../../../contracts/browser/admin-finance-reads.ts, ../../../composition/billing/admin-reads.ts, ../schemas/admin-read-views.ts]
last_updated: 2026-11-07
---

# Staff finance read procedures

[admin-read-procedures.ts](admin-read-procedures.ts) binds the [private browser contract](../../../contracts/browser/admin-finance-reads.ts) to the narrow `financeReads` capability. Procedures authorize through `OperationContext` and never construct application dependencies. The [provider](../../../composition/billing/admin-reads.ts) creates one dependency graph after admission and binds the canonical [Administration/Billing readers](../../administration/billing/README.md).

The transport registers this domain once in `browserContractDomains`, supplies `createAdminFinanceReadContext({ operation })`, and invokes providers and procedures inside the trusted cookie-session scope. The generated `browser/admin-finance-reads.ts` module exposes the existing Action envelope; the browser client uses the same operation IDs. These reads do not enter public/admin bearer discovery. Checkout recovery reuses `readCheckoutRecovery` from [admin-billing](../../../contracts/browser/admin-billing.ts).

Inputs reuse bounded domain schemas. `readCurrentAssets` accepts a canonical Billing target and adapts its optional resource to the native reader; catalog bindings and workspace headers wrap their primitive native arguments in named objects. All other inputs preserve the native query/detail structure, including separate allocation/event/ledger cursors. Catalog identity/revision, exact resource ownership, review subject scope, stored monetary facts and exact-target asset recovery remain owned by the native readers. Collection reads do not perform per-customer recovery.

Outputs preserve native reader types and oRPC serialization. Workspace headers and form choices use real Zod output schemas. Other financial aggregates currently declare explicit static `type<T>()` outputs, so they do not acquire runtime response validation from this adapter. They return the native projections directly without serializing through JSON or exposing the dependency graph. Domain-owned response schemas can replace these static declarations when available without changing operation IDs or payloads.

[Schema tests](../schemas/admin-read-views.test.ts), [procedure tests](admin-read-procedures.test.ts) and [provider tests](../../../composition/billing/admin-reads.test.ts) cover bounded queries, admission, native delegation, scope/evidence identities and preserved output. The migration controller owns test and generator execution; see the [assignment](../../../../../../.controller/application-composition/xsaasr-1/tasks/admin-finance-reads.md).
