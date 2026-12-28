/** @aiPurpose Persist immutable atomic notification publications and independently owned read receipts. */
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { InferSelectModel } from "drizzle-orm";
import type { NotificationCategory, NotificationContent, NotificationRecipients } from "../model/index";
import { createRandomId } from "../../../runtime/utils/random-token";
import { userTable } from "../../identity/storage/user-schema";

/** @aiPurpose Own the durable namespace/key and original command facts. @aiUsage Export through the shared schema; publishedAt is null only within its uncommitted batch. */
export const notificationTable = sqliteTable("notification", {
  id: text().primaryKey().$defaultFn(() => `ntf_${createRandomId()}`).notNull(),
  createdAt: integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()).notNull(),
  sourceNamespace: text().notNull(),
  requestKey: text().notNull(),
  requestedAt: integer({ mode: "timestamp_ms" }).notNull(),
  recipients: text({ mode: "json" }).$type<NotificationRecipients>().notNull(),
  category: text().$type<NotificationCategory>().notNull(),
  content: text({ mode: "json" }).$type<NotificationContent>().notNull(),
  explicitExpiresAt: integer({ mode: "timestamp_ms" }),
  expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
  publishedAt: integer({ mode: "timestamp_ms" }),
  recipientCount: integer().notNull(),
  actorUserId: text().references(() => userTable.id, { onDelete: "set null" }),
  feedbackId: text(),
  contactId: text(),
  retainUntil: integer({ mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("notification_source_request_unique").on(table.sourceNamespace, table.requestKey),
  index("notification_published_id_idx").on(table.publishedAt, table.id),
  index("notification_retention_idx").on(table.retainUntil, table.id),
]);

/** @aiPurpose Hold one personal receipt per publication with its first read time. @aiUsage Both parent and user deletion cascade; never reconstruct receipts after publication. */
export const notificationReceiptTable = sqliteTable("notification_receipt", {
  notificationId: text().notNull().references(() => notificationTable.id, { onDelete: "cascade" }),
  userId: text().notNull().references(() => userTable.id, { onDelete: "cascade" }),
  createdAt: integer({ mode: "timestamp_ms" }).notNull(),
  readAt: integer({ mode: "timestamp_ms" }),
}, (table) => [
  primaryKey({ columns: [table.notificationId, table.userId] }),
  index("notification_receipt_user_read_idx").on(table.userId, table.readAt, table.notificationId),
]);

export type NotificationRecord = InferSelectModel<typeof notificationTable>;
