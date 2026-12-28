/** @aiPurpose Implement notification persistence with one injected D1 session and atomic recipient snapshots. */
import "server-only";
import { and, count, eq, exists, getTableColumns, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { SQLiteDialect } from "drizzle-orm/sqlite-core";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable, teamTable, teamMembershipTable } from "@xsaas/app/db/schema.ts";
import { notificationTable, notificationReceiptTable, type NotificationRecord } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { getActiveMembershipSql } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import type { AdminNotification, NotificationRecipients, Publication } from "@xsaas/saas-server/modules/notifications/model/index.ts";
import type { NotificationPublicationRequest, NotificationRepo, NotificationPublishResult } from "./contracts";
import { NOTIFICATION_MIN_RETENTION_MS, NOTIFICATION_RECIPIENT_LIMIT, NOTIFICATION_REQUEST_WINDOW_MS } from "@xsaas/saas-server/modules/notifications/policy/index.ts";
import { readRepositorySelect } from "@xsaas/saas-server/runtime/storage/index.ts";
import { createNotificationInboxQuery, getNotificationPageSql, visibleNotification } from "./inbox-query";

const dialect = new SQLiteDialect();
const RETENTION_RECEIPT_BATCH_SIZE = 1_000;
const RETENTION_NOTIFICATION_BATCH_SIZE = 100;

type NotificationDatabase = ReturnType<typeof getDB>;

/** @aiPurpose Create a D1 implementation of the notification storage contract. @aiUsage Supply a primary-consistent request/task session; no database is acquired by this factory. */
export function createNotificationRepo({ db }: { db: NotificationDatabase }): NotificationRepo {
  return {
    async findByRequest({ sourceNamespace, requestKey }) {
      try {
        const [record] = await db.select().from(notificationTable)
          .where(and(eq(notificationTable.sourceNamespace, sourceNamespace), eq(notificationTable.requestKey, requestKey))).limit(1);
        return record ? toAdminNotification(record) : null;
      } catch (error) {
        throw new Error("Notification repository unavailable", { cause: error });
      }
    },
    async publishAtomically({ request, now, expiresAt }) {
      try {
        await db.$client.batch(buildPublicationBatch({ db, request, now, expiresAt }));
        return { status: "committed" };
      } catch (error) {
        const code = classifyBatchError({ error, recipients: request.command.recipients });
        if (code) {
          return { status: "rejected", code };
        }
        throw new Error("Notification repository unavailable", { cause: error });
      }
    },
    async countRecipients({ recipients, now }) {
      return (await notificationCandidates({ db, recipients, now })).length;
    },
    async listPublications({ limit, boundary }) {
      const { before, orderBy } = getNotificationPageSql({ boundary });
      const records = await db.select().from(notificationTable)
        .where(and(isNotNull(notificationTable.publishedAt), before)).orderBy(...orderBy).limit(limit);
      return records.map(toAdminNotification);
    },
    async inspectPublication({ notificationId }) {
      const [record] = await db.select().from(notificationTable)
        .where(and(eq(notificationTable.id, notificationId), isNotNull(notificationTable.publishedAt))).limit(1);
      return record ? toAdminNotification(record) : null;
    },
    async listInbox({ userId, now, limit, boundary, unreadOnly }) {
      const select = createNotificationInboxQuery({ database: db, input: { userId, now, limit, boundary, unreadOnly },
        columns: { ...getTableColumns(notificationTable), readAt: notificationReceiptTable.readAt } });
      const records = await readRepositorySelect({ database: db.$client, select });
      return records.map(({ readAt, ...notification }) => ({
        ...toPublication(notification), category: notification.category, content: notification.content, readAt: readAt?.toISOString() ?? null,
      }));
    },
    async countUnread({ userId, now }) {
      const [result] = await db.select({ value: count() }).from(notificationReceiptTable)
        .innerJoin(notificationTable, eq(notificationTable.id, notificationReceiptTable.notificationId))
        .where(and(visibleNotification({ userId, now }), isNull(notificationReceiptTable.readAt)));
      return result.value;
    },
    async markRead({ userId, notificationId, now }) {
      const visible = db.select({ id: notificationTable.id }).from(notificationTable)
        .where(and(eq(notificationTable.id, notificationReceiptTable.notificationId), visibleNotification({ userId, now })));
      const [receipt] = await db.update(notificationReceiptTable)
        .set({ readAt: sql`coalesce(${notificationReceiptTable.readAt}, ${now.getTime()})` })
        .where(and(eq(notificationReceiptTable.notificationId, notificationId), eq(notificationReceiptTable.userId, userId), exists(visible)))
        .returning({ readAt: notificationReceiptTable.readAt });
      return receipt?.readAt ? { readAt: receipt.readAt.toISOString() } : null;
    },
    async cleanupExpired({ now }) {
      const timestamp = now.getTime();
      const results = await db.$client.batch([
        prepareSql({ db, statement: sql`delete from ${notificationReceiptTable} where ("notificationId", "userId") in (
          select ${notificationReceiptTable.notificationId}, ${notificationReceiptTable.userId} from ${notificationReceiptTable}
          inner join ${notificationTable} on ${notificationTable.id} = ${notificationReceiptTable.notificationId}
          where ${notificationTable.retainUntil} <= ${timestamp} order by ${notificationTable.retainUntil}, ${notificationTable.id}
          limit ${RETENTION_RECEIPT_BATCH_SIZE})` }),
        prepareSql({ db, statement: sql`delete from ${notificationTable} where "id" in (
          select ${notificationTable.id} from ${notificationTable} where ${notificationTable.retainUntil} <= ${timestamp}
          and not exists (select 1 from ${notificationReceiptTable} where ${notificationReceiptTable.notificationId} = ${notificationTable.id})
          order by ${notificationTable.retainUntil}, ${notificationTable.id} limit ${RETENTION_NOTIFICATION_BATCH_SIZE})` }),
      ]);
      return { receiptsDeleted: results[0].meta.changes, notificationsDeleted: results[1].meta.changes };
    },
  };
}

/** @aiPurpose Use a single bounded candidate rule for preview and atomic publication. @aiUsage Do not use a preview result as permission to insert receipts later. */
function notificationCandidates({ db, recipients, now }: { db: NotificationDatabase; recipients: NotificationRecipients; now: Date }) {
  if (recipients.type === "team") {
    return db.select({ userId: userTable.id }).from(userTable)
      .innerJoin(teamMembershipTable, eq(teamMembershipTable.userId, userTable.id))
      .innerJoin(teamTable, eq(teamTable.id, teamMembershipTable.teamId))
      .where(and(eq(teamTable.id, recipients.teamId), isNull(userTable.bannedAt), getActiveMembershipSql({ now })))
      .limit(NOTIFICATION_RECIPIENT_LIMIT + 1);
  }
  return db.select({ userId: userTable.id }).from(userTable)
    .where(and(isNull(userTable.bannedAt), recipients.type === "user" ? eq(userTable.id, recipients.userId) : undefined))
    .limit(NOTIFICATION_RECIPIENT_LIMIT + 1);
}

/** @aiPurpose Project only committed facts for callers. @aiUsage An unpublished row is an invariant violation, never a public accepted state. */
function toPublication(record: NotificationRecord): Publication {
  if (!record.publishedAt) {
    throw new Error("Notification repository unavailable");
  }
  return {
    notificationId: record.id, status: "completed", publishedAt: record.publishedAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(), recipientCount: record.recipientCount,
  };
}

/** @aiPurpose Return immutable request facts for authorized staff inspection. @aiUsage Reuse for list and detail; receipts are deliberately omitted. */
function toAdminNotification(record: NotificationRecord): AdminNotification {
  return {
    ...toPublication(record), sourceNamespace: record.sourceNamespace, requestKey: record.requestKey,
    requestedAt: record.requestedAt.toISOString(), recipients: record.recipients, category: record.category,
    content: record.content, explicitExpiresAt: record.explicitExpiresAt?.toISOString() ?? null,
    actorUserId: record.actorUserId, feedbackId: record.feedbackId, contactId: record.contactId,
  };
}

function buildPublicationBatch({ db, request, now, expiresAt }: { db: NotificationDatabase; request: NotificationPublicationRequest; now: Date; expiresAt: Date }) {
  const { command, sourceNamespace } = request;
  const nowMs = now.getTime();
  const key = and(eq(notificationTable.sourceNamespace, sourceNamespace), eq(notificationTable.requestKey, command.requestKey));
  const exists = sql`exists (select 1 from ${notificationTable} where ${key})`;
  const candidates = notificationCandidates({ db, recipients: command.recipients, now }).getSQL();
  const count = sql`(select count(*) from (${candidates}) as candidates)`;
  const available = command.recipients.type === "team"
    ? sql`exists (select 1 from ${teamTable} where ${teamTable.id} = ${command.recipients.teamId})`
    : command.recipients.type === "user" ? sql`${count} = 1` : sql`1`;
  const authorized = sourceNamespace === "admin"
    ? sql`exists (select 1 from ${userTable} where ${userTable.id} = ${request.actorUserId} and ${userTable.role} = ${ROLES_ENUM.ADMIN} and ${userTable.bannedAt} is null)`
    : sql`1`;
  const insert = db.insert(notificationTable).values({
    createdAt: now,
    sourceNamespace: sql`case when ${exists} or ${authorized} then ${sourceNamespace} else null end`,
    requestKey: command.requestKey,
    requestedAt: sql`(select ${Date.parse(command.requestedAt)} where ${exists} or (${Date.parse(command.requestedAt)} <= ${nowMs} and ${nowMs} <= ${Date.parse(command.requestedAt) + NOTIFICATION_REQUEST_WINDOW_MS}))`,
    recipients: sql`case when ${exists} or ${available} then ${JSON.stringify(command.recipients)} else null end`,
    category: command.category, content: command.content,
    explicitExpiresAt: command.expiresAt ? new Date(command.expiresAt) : null,
    expiresAt, publishedAt: null,
    // Existing keys short-circuit source enumeration even when their competing insert is still in flight.
    recipientCount: sql`case when ${exists} then 0 else (select ${count} where ${count} <= ${NOTIFICATION_RECIPIENT_LIMIT}) end`,
    actorUserId: request.actorUserId, feedbackId: request.feedbackId, contactId: request.contactId,
    retainUntil: new Date(Math.max(expiresAt.getTime(), nowMs + NOTIFICATION_MIN_RETENTION_MS, Date.parse(command.requestedAt) + NOTIFICATION_REQUEST_WINDOW_MS)),
  }).onConflictDoNothing({ target: [notificationTable.sourceNamespace, notificationTable.requestKey] }).toSQL();
  const pending = and(key, isNull(notificationTable.publishedAt));
  const receipts = sql`insert into ${notificationReceiptTable} ("notificationId", "userId", "createdAt", "readAt")
    select ${notificationTable.id}, candidates."id", ${nowMs}, null
    from ${notificationTable} cross join (${candidates}) as candidates where ${pending}`;
  const actualCount = sql`(select count(*) from ${notificationReceiptTable} where ${notificationReceiptTable.notificationId} = ${notificationTable.id})`;
  // NOT NULL turns a violated invariant into a real SQL failure, rolling back parent and every receipt.
  const complete = sql`update ${notificationTable} set "publishedAt" = ${nowMs},
    "expiresAt" = case when ${actualCount} = ${notificationTable.recipientCount} then ${notificationTable.expiresAt} else null end
    where ${pending}`;
  return [db.$client.prepare(insert.sql).bind(...insert.params), prepareSql({ db, statement: receipts }), prepareSql({ db, statement: complete })];
}

function prepareSql({ db, statement }: { db: NotificationDatabase; statement: SQL }) {
  const query = dialect.sqlToQuery(statement);
  return db.$client.prepare(query.sql).bind(...query.params);
}

function classifyBatchError({ error, recipients }: { error: unknown; recipients: NotificationRecipients }): Extract<NotificationPublishResult, { status: "rejected" }>["code"] | null {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    if (current.message.includes("NOT NULL constraint failed: notification.recipientCount")) {
      return "notification_snapshot_capacity_exceeded";
    }
    if (current.message.includes("NOT NULL constraint failed: notification.recipients")) {
      return recipients.type === "team" ? "notification_team_unavailable" : "notification_recipient_unavailable";
    }
    if (current.message.includes("NOT NULL constraint failed: notification.requestedAt")) {
      return "notification_request_expired";
    }
    current = current.cause;
  }
  return null;
}
