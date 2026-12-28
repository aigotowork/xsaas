# Retention

[RetentionService](contracts.ts) supplies trusted bounded cleanup. The [implementation](retention.ts) receives its [ports](ports.ts), including the independent [RetentionRepo](repository/README.md). [Application composition](../../composition/scheduler/retention.ts) supplies the current database session to that Repo, API key guarded deletion, the same CMS version-history pruning capability used by writes, Workers cache invalidation, and optional R2/KV bindings. It is created only by a claimed maintenance callback.

The scheduler owns cadence and independent failure settlement. Retention owns bounded cleanup and resume order; API Keys owns credential audit/cache deletion, and CMS owns the history survivor rule. No default service, global D1 session, application import or alternate copy of a liveness/cap rule exists in the implementation.

BetterAuth session and verification retention stays in Identity's required `purgeAuthRecords({ now })` capability. Scheduler invokes it alongside these sweeps under the same retention claim; this module does not duplicate authentication deletion rules.

| Sweep | Invariant |
| --- | --- |
| Dead API keys | Select a bounded page with the canonical liveness predicate. Pass the same cutoff to guarded deletion, preserving its atomic audit and cache cleanup. The audit clock remains the actual task clock. |
| Invitations | Select expired, unaccepted invitations and repeat that predicate inside bounded deletes. Accepted join history survives. |
| CMS history | Disabled CMS performs no backlog read. Backlogged entries use the write-path pruning capability in bounded batches, including rows that predate the cap. |
| R2 objects | List only the CMS image prefix, ignore young uploads, and compare whole keys against D1 in bounded lookup batches. Send deletion arrays, then purge the corresponding cache tags. |
| R2 progress | Keep the page/delete ceilings and cursor TTL in the existing retention constants. Save progress after deletion/cache work. At the deletion ceiling park the start of the current page so its unvisited tail gets another turn. A rejected stored cursor restarts once from the beginning. |

The [existing D1 integration scenarios](../../../../../tests/integration/retention-sweep.test.ts) retain boundary, batching, resume and idempotence cases. [Native injection tests](retention.test.ts) cover disabled reads, original credential cutoffs and shared history pruning. Runtime execution is deferred to the controller's verification window.
