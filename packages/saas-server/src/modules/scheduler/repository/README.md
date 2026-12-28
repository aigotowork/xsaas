# Scheduler Repo

The [contract](contracts.ts) expresses durable job upsert, dispatch selection, deletion and diagnostics reads. The [client](client.ts) owns D1 query construction and row mapping; Queue acceptance and send-before-delete ordering remain in Scheduler.

`scheduledJobsQueryOptions` is also consumed by [inspection.ts](inspection.ts), the automatically discovered diagnostic declaration. Its observed query uses the same interval rounding, filtering and ordering as the repository read; the unique input schema supplies validation and form controls.
