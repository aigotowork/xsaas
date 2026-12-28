/** @aiPurpose Own immutable account suspension history with the existing persistence semantics. */
import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { sql } from "drizzle-orm";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

type UserBanEventAction = "ban" | "unban";

// Append-only record of every ban and unban. State lives on `user.bannedAt`; the reason, the
// actor, and the notice facts live here, one row per action, never updated after its facts are
// stamped and never deleted. A ban -> unban -> ban cycle therefore keeps every round, which is
// the shape abuse work actually deals with.
export const userBanEventTable = sqliteTable("user_ban_event", {
  ...commonColumns,
  // Runtime default instead of commonColumns' SQL DEFAULT: new tables must not introduce
  // database-level defaults (see CLAUDE.md D1 schema-change safety).
  updateCounter: integer().$defaultFn(() => 0).$onUpdate(() => sql`updateCounter + 1`),
  id: text().primaryKey().$defaultFn(() => `bevt_${createRandomId()}`).notNull(),
  userId: text().notNull().references(() => userTable.id),
  // "ban" | "unban". Plain text, not an enum: a SQLite CHECK constraint would force a table
  // rebuild to extend the set later.
  action: text({ length: 20 }).$type<UserBanEventAction>().notNull(),
  // Staff-only. Required for both actions. No code path copies this into an email payload.
  internalReason: text({ length: BAN_REASON_MAX_LENGTH }).notNull(),
  // What the user is told, verbatim. Null = the notice carried no reason, either because staff
  // wrote none or because no notice was sent at all.
  externalReason: text({ length: BAN_REASON_MAX_LENGTH }),
  // The admin who acted. Plain text rather than a second FK to `user`: an actor who is later
  // deleted must not be able to block the write, and this is a record, not a relation.
  actorUserId: text({ length: 255 }),
  // Null = no notice was sent, either because staff chose silence or because the account had
  // no email address. Set when the notice was queued.
  noticeQueuedAt: integer({ mode: "timestamp" }),
  // Ban events only: how many owned-team subscriptions this ban cancelled. The unban notice
  // reads it from the most recent ban event.
  cancelledSubscriptionCount: integer(),
}, (table) => ([
  // The only access pattern: one user's events, newest first.
  index("user_ban_event_user_created_at_idx").on(table.userId, table.createdAt),
]));
