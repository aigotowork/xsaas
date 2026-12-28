# Browser database execution

[DatabaseStudio](contracts.ts) is the guarded workbench's data-query capability.
[createDatabaseStudio](service.ts) receives an executor; the [D1 adapter](adapters.ts) uses the
original request session and submits a transaction as one atomic batch. The
[application factory](../../../composition/admin/database-studio.ts) selects that adapter after the route's
cookie administrator, Origin, content-type and bounded-payload checks. No service is initialized globally.

The existing SQL keyword/separator policy, protected-table introspection filter, boolean bindings,
JSON transformations and read/write counters are unchanged. All statements are admitted before the
executor runs. Malformed returned JSON cannot make a committed edit appear failed. Execution errors
propagate without replaying a potentially committed write. Schema changes remain migrations.

[Native injection tests](tests/service.test.ts) cover admission before effects, one atomic invocation,
metadata filtering and uncertain-write behavior. [Real-D1 tests](../../../../../../tests/integration/database-studio.test.ts)
retain vendor introspection, atomic rollback and write-result coverage. Product behavior and limits
remain in [the workbench design](../../../../../../docs/data/studio.md).
