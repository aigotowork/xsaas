# Workspace saved articles

The application owns a saved article and notes within an immutable workspace/content identity. [index.ts](index.ts) exposes member/staff services and dependency contracts; [contracts.ts](contracts.ts) owns the repository and narrow Team/Content/actor capabilities; [service.ts](service.ts) implements use cases. Browser-safe schemas and operations live in [pure contracts](../../contracts/README.md).

Member calls authorize a current verified actor and native `getTeamForCaller` before repository access. Visible active guests collaborate; membership expiry, personal ownership, audience and cross-tenant refusal stay with Team. Staff operations require an independent live staff capability on every call. No actor or bypass flag enters from input.

The durable entry owns its reference, note and revision. Its source fields reuse the canonical candidate schema; its historical locale is a bounded opaque identity using the existing `idField` rule. Reads, lookup and mutation outputs preserve that spelling after a locale is disabled or removed from the application catalog. Creation and choice references use the current enabled-locale enum. The storage port preserves historical identities; service creation still validates current admission.

Creation accepts only docs articles admitted by the native public-route ownership predicate and records the admitted actor. The same public-article selector supplies creation choices and read metadata. A workspace may save each content identity once. Notes are bounded; update/delete compare the expected revision. Missing rows return NOT_FOUND and stale rows CONFLICT, without replacement writes. Updates and deletion do not read Content.

```mermaid
flowchart LR
  Member[Member operation] --> Team[Live actor and Team visibility]
  Staff[Staff operation] --> Admin[Independent live staff authority]
  Team --> Repo[Durable workspace entry]
  Admin --> Repo
  Repo --> Projection[Entry with current metadata state]
  Public[Public Content collection] --> Projection
  Public --> Choices[Current creation choices]
```

The [native operation outputs](../../contracts/workspace-library.ts) expose three metadata states. Only `available` carries a title and pathname, taken from a currently public real served article. `unavailable` means the locale/collection is disabled or a successful public collection read contains no admitted match; draft facts never enter that projection. `unresolved` means the Content result failed or its read rejected unexpectedly. It makes no removal claim and carries no unverified title/link. Entry fields remain present in all three states. Explicit Content `ActionError`s propagate; live authority and repository operations are outside metadata recovery and their errors remain failures.

List/get/unique-reference recovery read durable rows first, then request each needed enabled locale's public collection once. Empty pages, absent references and historical disabled locales need no Content read. The existing Content port has no identity lookup; `readByPath` needs a pathname that durable entries do not own. This implementation keeps the narrow `listCollection` capability and does not invent a pathname from a record ID. A collection failure conservatively makes its affected entries unresolved; it does not prove individual source health.

The Library choice limit applies to choices and creation, never to the durable read projection. Content retains its own independent budget: if that budget fails, saved notes remain readable with unresolved metadata. The selected application currently uses the same numeric capacity for both budgets, so the real HTTP capacity control exercises this failure branch; the unit control also verifies a ready collection larger than the choice limit. No Content budget, history, schema or source-selection policy changes here.

`findSavedReference` reads the exact unique identity after an uncertain create response. It reports a current fact, without a receipt, replay or exactly-once guarantee. [Product and Admin](../../client/src/README.md) retain original mutation inputs and explicitly reconcile current state. [Composition](../workspace-composition.ts) supplies real adapters and native identity/Team capabilities; generation, migration and actual runtime acceptance remain central prerequisites.

The [domain unit scenarios](../../tests/unit/workspace-library.test.ts) and [D1](../../tests/integration/workspace-library-repo.test.ts)/[native HTTP](../../tests/integration/workspace-library-http.test.ts) controls cover these changed guarantees. Source implementation and regression authorship are complete; execution and combined UI acceptance belong to the [current Task](../../../../.controller/application-composition/xsaasr-1/tasks/library-read-domain.md), and are not implied by this README.
