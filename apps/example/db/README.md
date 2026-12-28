# Native database inputs

[schema.ts](schema.ts) reexports the canonical shared base schema and the application-owned [library-schema.ts](library-schema.ts). The latter declares workspace/content uniqueness, revision CAS fields and app-owned foreign keys: team deletion cascades app rows, while creator deletion retains notes with a null author. Runtime factories supply identifiers and timestamps; there are no SQL defaults.

The [app manifest](../package.json) and [native Wrangler configuration](../host/wrangler.jsonc) select this application's own `db/migrations` directory. The two base histories were inherited byte-for-byte; Starter's history remains independent.

[drizzle.config.ts](drizzle.config.ts) resolves the explicit Example application context and selects its own schema/output without a development database or Starter target. The existing selected `db:generate` command runs native drizzle-kit with this directory as cwd, so its native `schema: "./schema.ts"` names this application's exported schema; its inherited resolver supplies selected aliases. Output still uses the absolute selected migration root. The app manifest exposes that same command. No separate SQL writer or generated initial history is introduced.

The inherited histories `20261102215317_initial_better_auth` and `20261103073340_restore_cms_search` remain byte-identical. Native Drizzle generated the single `20261109165206_workspace_library` increment; central reviewed its complete SQL/snapshot delta with no existing DDL changes or rebuild tripwire. Disposable fresh/upgrade replay and unchanged reapply passed with all76 existing application table definitions and complete rows preserved, including real credential/session/workspace sentinels. Native quick-check and foreign-key checks passed. Real D1 business acceptance is tracked in [central verification](../../../.controller/application-composition/xsaasr-1/central-verification.md#selected-application-receiving-2026-11-10); generation and review alone do not establish runtime behavior.

[seed.sql](seed.sql) still executes only a readiness query. It provisions no password accounts, staff, memberships or private library fixtures. [Test account inputs](../tests/fixtures/README.md) therefore require real central provisioning before browser acceptance.

Local resource state is selected through canonical application context and isolated from other apps. See the [application guide](../README.md) for state locations and [migration guidance](../../../docs/data/migrations.md) before changing database/history ownership.
