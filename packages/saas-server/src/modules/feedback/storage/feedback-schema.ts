/** @aiPurpose Persist immutable feedback and minimal contact acceptance without copying channel content. */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { createRandomId } from "../../../runtime/utils/random-token";
import { userTable } from "../../identity/storage/user-schema";

export const feedbackSubmissionTable = sqliteTable("feedback_submission", {
  id: text().primaryKey().$defaultFn(() => `fb_${createRandomId()}`).notNull(),
  submissionKey: text({ length: 36 }).notNull(),
  message: text({ length: 4_000 }).notNull(),
  contactEmail: text({ length: 255 }),
  userId: text().references(() => userTable.id, { onDelete: "set null" }),
  sourcePath: text({ length: 512 }),
  source: text({ enum: ["web_form", "public_api"] }).notNull(),
  locale: text({ length: 10 }).$type<Locale>().notNull(),
  state: text({ enum: ["new", "handled"] }).notNull(),
  revision: integer().notNull(),
  createdAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
  handledAt: integer({ mode: "timestamp_ms" }),
  // An opaque audit actor survives deletion of the administrator account.
  handledByUserId: text({ length: 255 }),
}, (table) => [
  uniqueIndex("feedback_submission_key_unique").on(table.submissionKey),
  index("feedback_submission_created_idx").on(table.createdAt, table.id),
  index("feedback_submission_state_created_idx").on(table.state, table.createdAt, table.id),
  index("feedback_submission_source_created_idx").on(table.source, table.createdAt, table.id),
  index("feedback_submission_user_idx").on(table.userId),
]);

// Channel content stays in its owning domain; this row retains only intent and acceptance evidence.
export const feedbackContactTable = sqliteTable("feedback_contact", {
  id: text().primaryKey().$defaultFn(() => `fbc_${createRandomId()}`).notNull(),
  requestKey: text({ length: 36 }).notNull(),
  feedbackId: text().references(() => feedbackSubmissionTable.id).notNull(),
  actorUserId: text({ length: 255 }).notNull(),
  channel: text({ enum: ["email", "notification"] }).notNull(),
  recipientEmail: text({ length: 255 }),
  recipientUserId: text().references(() => userTable.id, { onDelete: "set null" }),
  acceptanceState: text({ enum: ["unconfirmed", "accepted", "rejected"] }).notNull(),
  targetId: text({ length: 255 }),
  lastErrorCode: text({ length: 255 }),
  createdAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
  updatedAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
}, (table) => [
  uniqueIndex("feedback_contact_request_key_unique").on(table.requestKey),
  index("feedback_contact_feedback_created_idx").on(table.feedbackId, table.createdAt, table.id),
  uniqueIndex("feedback_contact_channel_target_unique").on(table.channel, table.targetId),
  index("feedback_contact_user_idx").on(table.recipientUserId),
]);
