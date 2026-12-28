# Read-only database inspection

[The native contract](contracts.ts) exposes `DatabaseInspector.list`, `describe`, `run` and `explore`; the
[factory](scenarios.ts) receives [repository, domain read, translation and clock capabilities](ports.ts).
[The application](../../../composition/admin/database-inspector.ts) chooses the [diagnostic Repo](../../diagnostics/repository/README.md) and native domain
reads. Target reads and subsequent EQP diagnostics share the same supplied session.

The [scenario directory](catalog.ts) joins discovered input schemas with injected query capabilities,
requiring exactly one capability per input. It derives parameter controls, choices and bounds from
those schemas without reading records. Dynamic catalog and column keys use the existing translation
boundary; browser refusal messages retain their generated errors descriptor. The
[private browser contract](../../../contracts/browser/database-inspector.ts) and shared HTTP runtime
require cookie/live-admin admission, same-origin JSON and bounded input before the
[native binding](../../../runtime/http/browser/database-inspector.ts) invokes the injected inspector. Its
application factory delays D1 acquisition until that validated execution. The existing typed browser
client uses `/api/browser/database/scenarios` and `/api/browser/database/explore`; table-result and
correlated-execution response shapes and `no-store` headers are preserved.

The Repo executes the shared scheduled-job, team-member and notification-inbox queries once,
with their original codecs, parameters, extra truncation row and same-call metadata. Other scenarios
receive the owning domains' bounded projections. Balance calculations, fulfillment state and the
latest global feature-history window are not reimplemented. [Computed projections](computed-queries.ts)
own both their result columns and row mappings; their lineage remains partial and metrics unavailable.

Wall instants, monotonic elapsed time and run IDs come from the injected clock. Request IDs and
canonical parameter snapshots retain their original meaning. [Graph mapping](graphs) uses the
same returned result and complete projected native primary keys, including composite keys. Queries
derive connections, conditions and ordering from their real Select; unsupported expressions retain
partial coverage. [Observation and plan interpretation](execution) keep the existing statement/node
budgets, separate target and diagnostic costs, and retain partial or unknown coverage. A failed
plan does not discard valid target data; a failed target returns `QUERY_FAILED` without private
exception text. No diagnostic repeats the target SELECT.

[Injected scenarios](tests/scenarios.test.ts), [observation fixtures](execution/observation.test.ts),
[private HTTP policy fixtures](../../../runtime/http/browser/database-inspector.test.ts) and
[real-D1 scenarios](../../../../../../tests/integration/database-explorer.test.ts) cover those boundaries.
The [inspection design](../../../../../../docs/data/inspection.md) owns the wider model and UI semantics.
