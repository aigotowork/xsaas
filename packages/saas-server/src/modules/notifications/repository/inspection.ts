/** @aiPurpose Expose a bounded inbox projection through automatic query discovery. */
import "server-only";
import { notificationTable, notificationReceiptTable } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import { NOTIFICATION_PAGE_LIMITS } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { notificationInboxInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/notifications.ts";
import { defineStoredDatabaseQuery } from "@xsaas/saas-server/runtime/storage/index.ts";
import { createNotificationInboxQuery } from "./inbox-query";

export const databaseQueries = [defineStoredDatabaseQuery({
  input: notificationInboxInput, preview: { userId: "__scope__" }, limit: (parameters) => parameters.limit ?? NOTIFICATION_PAGE_LIMITS.default,
  build: ({ database, parameters, now, fetchLimit }) => createNotificationInboxQuery({ database,
    input: { userId: parameters.userId, now, limit: fetchLimit,
      unreadOnly: parameters.unreadOnly ?? false, boundary: parameters.beforeAt === undefined || parameters.beforeId === undefined ? null : { at: parameters.beforeAt, id: parameters.beforeId } },
    columns: { notificationId: notificationTable.id, category: notificationTable.category, publishedAt: notificationTable.publishedAt,
      expiresAt: notificationTable.expiresAt, recipientCount: notificationTable.recipientCount, readAt: notificationReceiptTable.readAt,
      receiptNotificationId: notificationReceiptTable.notificationId, receiptUserId: notificationReceiptTable.userId },
  }),
})];
