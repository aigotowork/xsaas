# Scheduler

The scheduler owns durable delayed jobs, Queue routing and cron orchestration. Its [native contracts](contracts.ts) define producer, runner, worker and admin diagnostics capabilities; [ports](ports.ts) define delivery, clock and domain operations supplied by the application, including the independent [SchedulerRepo](repository/README.md) contract. The root [index](index.ts) exports declarations, factories and adapters only. [jobs](jobs.ts) is the separate pure message/schema entry; transactional email schemas belong to Email's `transactional-payload` entry.

[Storage](storage/README.md) owns the canonical durable-job table declaration; the application selects schema/relations and preserves its own migration history.

```mermaid
flowchart LR
  Producers[Trusted domain producers] --> Service[SchedulerService]
  Service --> Repo[SchedulerRepo]
  Service --> Queue[SchedulerQueuePort]
  Worker[Worker entrypoint] --> Application[Invocation application composition]
  Application --> Runtime[SchedulerWorker]
  Runtime --> Runner[ScheduledJobRunner]
  Runtime --> Maintenance[Injected domain maintenance]
  Runner --> Capabilities[Injected domain capabilities]
```

[Application producers and diagnostics](../../composition/scheduler/index.ts) select the current D1 session, queue and concrete HTTP client. [Application worker composition](../../composition/scheduler/worker.ts) supplies domain capabilities through literal lazy imports. The Worker creates the graph inside `runWithDataCache`; no service, D1 session, request identity or resource promise survives the invocation. Domain modules receive the capability they need and never import application composition.

| Boundary | Retained behavior |
| --- | --- |
| Scheduling | A job inside the Queue delay horizon is sent before deleting its persisted duplicate. A farther job is upserted by type and dedupe key. A failed send leaves durable recovery possible. Critical one-shot enqueues (`enqueueTeamSessionsRefresh`, `enqueueBillingCancelSubscription`) fall back to persisting a durable `scheduled_job` row when `queue.send` fails transiently so cron dispatches them later. |
| Dispatch | One bounded query ordered by `runAt`; each send and delete settle in order. The original run time and payload survive dispatch. |
| Queue | Each message settles before the next. Future work retries for the remaining time, capped at the Queue horizon. Handler failures use the existing linear, capped retry delay, tag `app.scheduler.dlq_imminent: true` when `attempts >= maxRetries` before routing to `<project>-scheduler-dlq`, and ack follows successful work only. |
| Job identity | Legacy email requires its stable Queue message ID and original `runAt`. CMS plans retain their revision and scheduled timestamp. Staff cancellation retries retain the fixed retry reason. |
| CMS purge | The application validates collection names with CMS's selector. The runner uses CMS's pure failure predicate: actual purge failure retries; missing configuration does not. |
| Maintenance | Every operation has its own outcome/exception span and independent settlement. Billing payment recovery finishes before due grants. A failed child cannot end a surviving sibling early. |
| Authentication | The required `purgeAuthRecords({ now })` capability runs under the existing retention claim and `auth_retention` span. Identity owns BetterAuth D1 session and verification cleanup; session-refresh jobs use its current D1/bearer lifecycle capability. |
| Pacing | OAuth and retention keep their existing KV keys and intervals. A due stamp is written before work, with a TTL longer than the cadence. A read failure or corrupt/future stamp fails toward running; a write failure prevents that paced group. KV pacing is not a distributed lock. |
| Disabled work | Application construction does not load providers. Trial recovery is supplied only when configured; analytics sources are gated before loading; orphan retention is supplied only with its binding and sweep flag. Paced callbacks load only after the claim. |
| Time | Cron dispatch/recovery receives the controller's original scheduled time. Queue eligibility and producer scheduling use the injected wall clock. Domain audit clocks and original cutoffs remain distinct. |
| Diagnostics | Bounded pending rows, metrics and Queue samples remain separate reads with the existing missing-config/binding/error states. Authentication stays at the admin entry. The SQL interval selector remains one shared adapter rule. |

Native injection tests are under [tests](tests); real D1 retention, delayed CMS purge and subscription job behavior remain under `tests/integration`. This SOURCE handoff does not claim runtime verification; pending commands and cross-domain integration dependencies are recorded in the original scheduler Task.
