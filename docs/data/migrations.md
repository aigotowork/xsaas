# Database and migrations

> [文档地图](../README.md) · [领域入口](README.md)

The day-to-day rules are in `AGENTS.md`. This is the reasoning behind them, plus the two procedures
too long to keep in an agent's context: understanding a generated table rebuild, and merging an
upstream template migration into a fork.

## Why D1 schema changes are dangerous

SQLite can only alter a table in place for a tiny whitelist of operations — rename a table, rename
a column, add a nullable unconstrained column, create/drop independent indexes/triggers/views.
Almost any other change to an existing table (types, nullability, defaults, PKs, unique/check
constraints, FKs, `STORED` generated columns, dropping columns) makes `drizzle-kit` emit a full
replacement-table migration: create a `__new_*` table, copy every row, drop the old table, rename.

On D1 that rebuild is dangerous. FK enforcement stays active during migrations — `DROP TABLE` can
fire `ON DELETE` cascades, and the generated `PRAGMA foreign_keys=OFF` does not help — and the
single `INSERT ... SELECT` copy can blow D1's 30-second query limit.

## The rules that follow

- Never introduce database-level defaults: no Drizzle `.default(...)` / SQL `DEFAULT`, including on
  new tables. Supply values on every insert; a runtime `$defaultFn()` is fine. Don't remove an
  existing production default just to comply — that itself rebuilds the table.
- Prefer independent `index()`/`uniqueIndex()` over schema-level `.unique()` unless the key is a
  primary/FK invariant: index changes only touch the index; constraint changes rebuild the table.
- New columns must be nullable and unconstrained (no `NOT NULL`, `PRIMARY KEY`, `UNIQUE`, or
  `STORED` on a populated table). Treat `DROP COLUMN` and generated-column changes as destructive;
  check dependent indexes, constraints, triggers, and views first.
- D1 has no transactions, so Drizzle transactions do not work. For writes that must land together,
  send one D1 batch: D1 rolls back the whole batch when one statement fails. Use Drizzle
  `db.batch([...])` for Drizzle queries; it sends one D1 batch and keeps the typed results. Use the
  raw client (`db.$client.batch([...])`) for raw prepared statements. For writes that cannot share
  a batch, order them so a failure leaves a safe state.
- Keep migrations pure schema: batch large data backfills separately, and no `VACUUM`/`REINDEX`
  (use `PRAGMA optimize` if maintenance is needed).
- If a production rebuild is genuinely unavoidable, get explicit user approval first, with a
  documented backup/Time Travel recovery point and rollback plan.
- Re-audit this behavior whenever `drizzle-kit` is upgraded.

## The tripwire

After `pnpm db:generate`, read the full generated SQL and the snapshot diff. If it contains
`CREATE TABLE __new_*`, `INSERT INTO __new_* ... SELECT`, `DROP TABLE`, `PRAGMA foreign_keys=OFF`,
or a `DROP COLUMN`/`ADD COLUMN` replacement pair — stop, do not apply or deploy.

A rebuild in the diff almost always means schema/snapshot/history drift rather than a change that
genuinely requires one. Find the drift, fix the source, and regenerate. Never hand-edit rebuild
statements out of a generated migration, and never use `PRAGMA legacy_alter_table` or
`defer_foreign_keys` to force one through.

## One migration per commit

A commit must never contain multiple new migrations unless a human is explicitly asked and gives
permission. Without it, consolidate before committing: delete the incremental migration files,
regenerate a single migration from the final schema, and reset/re-migrate local dev DB state so its
journal matches.

That covers migrations you authored. Migrations arriving from an upstream template merge follow the
next section instead.

## Custom SQLite schema

Drizzle snapshots cannot represent the CMS FTS5 virtual table. Its authoritative creation SQL is
[`packages/saas-server/src/modules/cms/storage/custom-schema.sql`](../../packages/saas-server/src/modules/cms/storage/custom-schema.sql). `pnpm db:generate NAME` invokes Drizzle
and appends that SQL only to a newly generated initial migration. It never changes an existing
migration or snapshot, and ordinary incremental generation retains Drizzle's output unchanged.

If an existing migration chain omitted the search table, run
`pnpm db:generate restore_cms_search --custom-schema`. This generates one new custom migration from
the canonical SQL, preserving the existing chain. The command refuses when the table is already
declared in history. It generates files only; it does not apply them to any database. For later FTS
definition changes, use a reviewed incremental migration; editing the creation source alone does
not update deployed databases.

The restoration creates an empty index; the schema migration does not backfill application data. For an existing database, apply the migration and rebuild the index in that same environment:

1. Locally, run `pnpm db:migrate:dev` to apply pending migrations to the normal `.wrangler/state` database. This preserves existing content; do not run `reset` or reseed it. The isolated E2E database under `tmp/e2e/wrangler-state` is a different environment.
2. Sign in as an administrator and open `/admin/system` in the site's current locale, for example `/zh/admin/system`. Under **Search indexes and results**, run **Rebuild all search indexes** and confirm. The existing `rebuild-search-index` action rebuilds only collections with search enabled and invalidates their search-result cache. Clearing the cache alone does not populate an empty index.
3. Wait for the action result, then search for a known published CMS entry in its own locale. Public search continues to enforce publication and locale checks. Repeating the rebuild is supported; it does not duplicate search rows.

The same operation is available to an authorized `admin:write` bearer client at `POST /api/admin/v1/system/search-index/rebuild`: send `{}` for all searchable collections or `{"collection":"<slug>"}` for one. Use the configured collection slug; the template enables search for `docs`. The [internal client guide](../../apps/starter/clients/admin-cli/README.md) describes authentication. For a deployed site, the existing GitHub Actions deployment applies remote migrations; run the rebuild against that deployed site afterward. A local rebuild does not update its remote database. A fresh site with no CMS entries has no existing content to backfill.

Read the full generated SQL and snapshot diff against the tripwire above before applying locally.
Replay the chain and run `tests/integration/cms-search-tokenizer.test.ts` to verify searchable slugs,
unindexed identifiers/collection metadata and accent folding against real D1.

## Merging template migrations into a fork

Each `snapshot.json` records the whole schema, so an upstream migration arrives describing a
database without the fork's tables; merged as-is it truncates the lineage and the next
`pnpm db:generate` recreates existing tables.

- Keep the incoming `migration.sql` and directory names untouched. Fix the merge by rebasing only
  `snapshot.json`: replay each migration's entity delta onto the fork's newest snapshot,
  oldest-first, and re-point `prevIds` while keeping the upstream `id` values.
- Take the delta baseline from the template ref, never the fork's same-id snapshot; they differ in
  content and getting it wrong fails silently.
- Done when `drizzle-kit check` and `pnpm db:generate` report no drift and `pnpm run test:e2e`
  replays the chain. If the upstream SQL assumes a schema the fork lacks, consolidate into one
  regenerated migration instead and re-add its data statements.

## Read replication and D1 sessions

The database runs its primary in one region. Read replication puts read-only copies in other
regions. A replica answers a read only through the D1 Sessions API, so `getDB` in `packages/saas-cloudflare/src/database/index.ts`
wraps the binding in `D1_DB.withSession(...)`. React `cache` gives one session for each request.

Two clients come from that file:

- `getDB()` starts the session with `first-primary`. The first query of the request goes to the
  primary. Later queries in the same request may use a replica that already holds the primary's
  bookmark. Use it for everything, including all writes.
- `getReadReplicaDB()` starts the session with `first-unconstrained`. The first query may go to any
  replica, which can lag the primary by a moment. Use it only inside a `"use cache: remote"` body,
  where the result is public data that the KV cache already serves for hours.

The app does not hand a bookmark from one request to the next. A page response streams, so the
Worker sets the response headers before the render finishes its queries; a bookmark cookie written
at that point would hold the wrong value. `first-primary` gives read-your-writes across requests
without a cookie: a form post writes on the primary, the redirect reads the primary again.

Know the cost of `getReadReplicaDB()`. If a cache fill runs while the replica still lags a fresh
publish, the old row goes into the KV cache for the whole TTL. Purge the CMS cache tag again if you
see this.

Because of that cost, one rule holds: keep a cached reader on `getDB()` when a write path drops its
cache tag and refills it in the same moment. The navigation tree and the tag list both do this, so
both stay on the primary. The entry, collection, and redirect readers refill only on the next
visitor request, so they use the replica.

### How to turn replication off

1. Set `REPLICA_SESSION_CONSTRAINT` in `packages/saas-cloudflare/src/database/index.ts` to `"first-primary"`. Every read then
   starts at the primary. The code keeps working, so you can do this alone.
2. To disable the feature on the database, set the mode to `disabled`:

   ```sh
   npx wrangler d1 read-replication disable <DATABASE_NAME>
   ```

   Or send `{"read_replication":{"mode":"disabled"}}` to
   `PATCH /accounts/{account_id}/d1/database/{database_id}`.

`placement.mode` in `apps/starter/host/wrangler.jsonc` is `smart`, so the Worker runs near the primary. Measure both
switches before you keep them. Smart Placement and read replication solve the same problem from
opposite ends, and the pair can win less than either one alone.

## References

- [D1 read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/)
- [Smart Placement](https://developers.cloudflare.com/workers/configuration/smart-placement/)
- [SQLite ALTER TABLE](https://www.sqlite.org/lang_altertable.html)
- [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
