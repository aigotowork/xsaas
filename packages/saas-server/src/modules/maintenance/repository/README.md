# Maintenance Repo

The [contract](contracts.ts) exposes bounded retention reads and guarded invitation deletion. The [client](client.ts) implements the D1 queries and rechecks invitation expiry in every delete batch.

Retention cadence, API key cleanup, CMS history pruning, object listing and cache invalidation remain owned by Scheduler, Identity, CMS and application composition. This Repo only selects database facts and rows.
