/** @aiPurpose Own registration blocklist facts independently of current account suspension. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";
import type { BlockedEmailKind } from "../auth/registration-pattern";
import { BLOCKED_EMAIL_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

// Email patterns that may not create an account. Governs registration only: an existing account
// is stopped by a ban, never by a row here. `value` is the parsed form the matcher compares
// against (see src/lib/auth/registration-pattern.ts), so every lookup is an indexed equality.
export const bannedEmailTable = sqliteTable("banned_email", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `bmail_${createRandomId()}`).notNull(),
  // "email" | "domain" | "domain-suffix". Plain text, not an enum: a SQLite CHECK constraint
  // would force a table rebuild to extend the set later.
  kind: text({ length: 20 }).$type<BlockedEmailKind>().notNull(),
  // The normalized value the matcher compares against: a full address for "email", a bare
  // domain for the two domain kinds. Never the raw `*@` pattern.
  value: text({ length: 255 }).notNull(),
  // What the admin typed, kept for the UI so the list reads back as it was entered.
  pattern: text({ length: 255 }).notNull(),
  reason: text({ length: BLOCKED_EMAIL_REASON_MAX_LENGTH }),
  createdByUserId: text({ length: 255 }),
}, (table) => ([
  uniqueIndex('banned_email_kind_value_unique').on(table.kind, table.value),
  index('banned_email_created_at_idx').on(table.createdAt),
]));
