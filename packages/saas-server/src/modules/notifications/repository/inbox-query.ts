/** @aiPurpose Own the personal inbox query, visibility and pagination SQL for every reader. */
import "server-only";
import { and, desc, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import type { QueryBuilder, SQLiteColumn } from "drizzle-orm/sqlite-core";
import { notificationReceiptTable, notificationTable } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import type { NotificationPageBoundary, NotificationRepo } from "./contracts";
import { repositoryProjection } from "@xsaas/saas-server/runtime/storage/index.ts";

/** @aiPurpose Construct the same inbox read for domain and inspection projections. @aiUsage The caller selects columns; ownership, publication, expiry and cursor rules remain shared. */
export function createNotificationInboxQuery<T extends Record<string, SQLiteColumn>>({ database, input, columns }: {
  database: Pick<QueryBuilder, "select">;
  input: Parameters<NotificationRepo["listInbox"]>[0];
  columns: T;
}) {
  const { userId, now, boundary, unreadOnly, limit } = input;
  const { before, orderBy } = getNotificationPageSql({ boundary });
  return { columns, query: database.select(repositoryProjection(columns)).from(notificationReceiptTable)
    .innerJoin(notificationTable, eq(notificationTable.id, notificationReceiptTable.notificationId))
    .where(and(visibleNotification({ userId, now }), unreadOnly ? isNull(notificationReceiptTable.readAt) : undefined, before))
    .orderBy(...orderBy).limit(limit) };
}

/** @aiPurpose Keep all inbox reads and receipt writes on the same visibility predicate. @aiUsage A receipt belongs to one user and a completed, unexpired publication. */
export function visibleNotification({ userId, now }: { userId: string; now: Date }) {
  return and(eq(notificationReceiptTable.userId, userId), isNotNull(notificationTable.publishedAt), gt(notificationTable.expiresAt, now));
}

/** @aiPurpose Preserve descending publication and ID cursor semantics. @aiUsage Services validate the cursor's owner and filter before supplying its boundary. */
export function getNotificationPageSql({ boundary }: { boundary: NotificationPageBoundary | null }) {
  return { before: boundary ? or(lt(notificationTable.publishedAt, new Date(boundary.at)),
    and(eq(notificationTable.publishedAt, new Date(boundary.at)), lt(notificationTable.id, boundary.id))) : undefined,
    orderBy: [desc(notificationTable.publishedAt), desc(notificationTable.id)] };
}
