# Fieldnotes storage

The [Host](../host/wrangler.jsonc) binds the independent local D1 named fieldnotes-local-db. The directory preserves Fieldnotes history; it consumes no Starter or Lumen migration. Read the [migration guide](../../../docs/data/migrations.md) before changing DDL.

| Entry | Responsibility |
| --- | --- |
| [schema.ts](schema.ts), [drizzle.config.ts](drizzle.config.ts) | Migration discovery over the app’s own tables and history |
| [historical-identity.ts](historical-identity.ts), [note-schema.ts](note-schema.ts) | Historical account/workspace shape and revisioned Notes table |
| [runtime-relations.ts](runtime-relations.ts) | Native Identity and Workspace table objects used for runtime joins |
| [Initial SQL](migrations/20261116064130_initial/migration.sql), [snapshot](migrations/20261116064130_initial/snapshot.json) | Original Fieldnotes history |
| [seed.sql](seed.sql) | SQL seed entry; browser staff setup belongs to [fixtures](../tests/fixtures/README.md) |
