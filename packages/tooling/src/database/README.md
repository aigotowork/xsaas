# Database generation

[`generate.mjs`](generate.mjs) runs the installed Drizzle CLI and preserves the custom SQLite schema
from [`src/db/custom-schema.sql`](../../../saas-server/src/modules/cms/storage/custom-schema.sql). `package.json` exposes it as
`pnpm db:generate NAME`. The script generates files and never applies them to a database.

The [migration guide](../../../../docs/data/migrations.md#custom-sqlite-schema) explains initial generation,
explicit restoration and the required SQL/snapshot review. [`generate.test.mjs`](generate.test.mjs)
covers history preservation, failure propagation and duplicate restoration prevention.
