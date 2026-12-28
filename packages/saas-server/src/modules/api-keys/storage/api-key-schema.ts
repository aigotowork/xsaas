/** @aiPurpose Own public machine credential persistence independently of immutable credential events. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { teamTable } from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";

// Machine credentials for the public API / MCP. The resolver in src/utils/kv-api-key.ts reads D1
// on each admission; no KV snapshot authorizes a key. Only the SHA-256 hash of the secret is stored —
// `keyPrefix` + `last4` exist purely so the UI can identify a key it can never show again.
export const apiKeyTable = sqliteTable("api_key", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `akey_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id),
  // Null = a personal key. Set = the key's audience: creating it needs MANAGE_API_KEYS, and it may
  // only ever act on that one team — never another, and never on account-level operations.
  teamId: text().references(() => teamTable.id),
  name: text({ length: 255 }).notNull(),
  keyHash: text({ length: 64 }).notNull(),
  keyPrefix: text({ length: 32 }).notNull(),
  last4: text({ length: 8 }).notNull(),
  // Snapshot of the granted scopes (JSON array), not resolved permissions: scopes only narrow
  // what the owner may do, and team authorization stays D1-authoritative at call time.
  scopes: text({ mode: "json" }).$type<string[]>().notNull(),
  expiresAt: integer({ mode: "timestamp" }),
  revokedAt: integer({ mode: "timestamp" }),
  // Throttled write, so it is a usage hint, not an audit log.
  lastUsedAt: integer({ mode: "timestamp" }),
}, (table) => ([
  // Independent unique index: the hash is the only lookup key on the authentication hot path.
  uniqueIndex('api_key_key_hash_unique').on(table.keyHash),
  index('api_key_user_id_idx').on(table.userId),
  index('api_key_team_id_idx').on(table.teamId),
]));
