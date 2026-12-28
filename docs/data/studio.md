# D1 database workbench

> [文档地图](../README.md) · [领域入口](README.md)

Platform administrators can open **Admin → Database** (`/admin/database`) to browse tables,
filter and edit records, inspect relationships, and execute SQLite SQL. Prisma Studio Core supplies
the workbench; application services continue using Drizzle. The packaged workbench controls are
currently English; the surrounding administration page follows the URL locale.

The database page also offers a data dictionary and curated scenario queries. The dictionary
explains table lifecycles, column meanings, storage units, null values and relationships. Structure
comes from the current Drizzle schema; descriptions live beside it in `apps/starter/db/dictionary/` and in
the application locale catalogs. It describes the business schema in this source version; Studio
can additionally discover runtime or temporary tables. See the
[inspection design](inspection.md) for ownership and extension rules.

The application-owned dictionary and scenario controls use the shared administration Ant Design
provider for language, light/dark themes and SSR styles. The embedded Studio retains its packaged
interface. The current dictionary covers 47 business tables; coverage checks require descriptions
for every exported business table and column as the schema evolves.

Choose a scenario, read its usage and result explanation, enter its parameters and run it. The
built-in queries are versioned with application code:

| Scenario | Inputs and interpretation |
| --- | --- |
| Pending scheduled jobs | Optional type, time range and row limit. Only jobs still awaiting Queue dispatch in D1; not a complete queue or execution history. |
| Workspace balances | Workspace ID. Uses the ledger's effective balance calculation, including expiry, held amounts and quota limits. This is the workspace's own account; resource accounts are separate. |
| Fulfillment diagnosis | Workspace ID, optional status, time range and row limit. Shows fulfillment status and failure code; the original grant reason is a separate field. |
| Feature changes | Optional feature key. Filters within the latest 30 changes across all keys; earlier matching changes can exist. Null override values mean inheritance, not false. |

Each scenario includes its code source and column explanations. SQL and bound parameters appear
when the executed query provides them; computed domain reads retain their original service source.
Scenario results are read-only and bounded, with a notice when the displayed set is truncated.
Input dates are converted to UTC; the dictionary separately describes physical storage units.

The browser uses the localized `/admin/database/query` POST endpoint with its session cookie.
Every request requires a browser administrator session, a matching Origin and bounded JSON input.
The server executes prepared statements through the existing D1 binding; no Cloudflare token or
database credentials are sent to the browser. Staged edits use a single D1 batch so a failed
statement rolls back the whole save. Execution logs contain the actor and read/write counts,
without SQL text, parameters or result values.

The curated browser-only `POST /api/browser/database/scenarios` and
`POST /api/browser/database/explore` operations use the private browser contract and shared
cookie-session, live-admin, required Origin and 8192-byte JSON admission policy. Both reject
Authorization headers and accept an allowlisted scenario ID, validated parameters and explicit
locale. The native browser HTTP client invokes the existing read services; outputs retain the
internal inspector DTO types without runtime output validation. Explorer query failures remain
correlated execution data, while transport failures use shared problem responses. Responses are
uncached. Personal saved SQL and shared user-authored queries are outside this first version.

Data edits take effect immediately and bypass application validation, cache invalidation and
external workflows such as Stripe synchronization. Use the existing business administration pages
when those effects are required. This workbench allows SELECT, WITH, INSERT, UPDATE, DELETE,
REPLACE and EXPLAIN; schema and connection commands remain outside this endpoint. Use project
migrations for schema changes. SQL runs under D1's platform limits; add appropriate LIMIT clauses
to manual queries. A browser cancellation does not guarantee an already submitted D1 write stops.

Integration boundaries: `packages/saas-server/src/modules/diagnostics/schemas/database-studio.schema.ts` validates the supported subset of
the vendor BFF protocol, `packages/saas-server/src/modules/administration/database-studio/` declares and executes it through an injected atomic executor, and the admin database route
owns authorization and rendering. The workbench is loaded only on its page. Optional AI, query
insights and migration transports are not configured.

The pinned `@prisma/studio-core` package includes a license permitting production use under
Apache 2.0 and requiring Prisma branding to remain visible and unchanged. Preserve the vendor
attribution. See the [upstream embedding contract](https://github.com/prisma/studio#embedding-prisma-studio)
and [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch).

The [native module](../../packages/saas-server/src/modules/administration/database-studio/README.md) and
[inspection module](../../packages/saas-server/src/modules/administration/database-inspector/README.md) document explicit dependency and
request lifetimes. Their application factories choose concrete readers/executors; the browser routes
retain their existing authorization, bounded-input and uncached-response policy. SOURCE refactoring
alone does not establish a new runtime verification result.
