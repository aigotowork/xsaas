/** @aiPurpose Read explicitly selected native identity evidence without credential or proof columns. */
import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, authSessionTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { analyticsContextTable, analyticsOutboxTable } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { emailMessageTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";
import { ANALYTICS_VALUES } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import type { NativeIdentityRepo } from "./contracts";

/** @aiPurpose Bind identity projections to the current D1 connection. @aiUsage Use only through a capability that has already checked live browser administration. */
export function createNativeIdentityRepo({ db }: { db: ReturnType<typeof getDB> }): NativeIdentityRepo {
  return {
    readAccountMethods: ({ userId }) => db.select({ providerId: accountTable.providerId,
      passwordSet: sql<boolean>`case when ${accountTable.password} is not null and ${accountTable.password} != '' then 1 else 0 end`.mapWith(Boolean) })
      .from(accountTable).where(eq(accountTable.userId, userId)),
    listSessions: ({ userId, now, offset, limit }) => db.select({
      id: authSessionTable.id, createdAt: authSessionTable.createdAt, updatedAt: authSessionTable.updatedAt,
      expiresAt: authSessionTable.expiresAt,
      ipAddress: sql<string | null>`substr(${authSessionTable.ipAddress}, 1, ${ADMIN_IDENTITY_LIMITS.ipAddressLength})`,
      userAgent: sql<string | null>`substr(${authSessionTable.userAgent}, 1, ${ADMIN_IDENTITY_LIMITS.userAgentLength})`,
    }).from(authSessionTable).where(and(eq(authSessionTable.userId, userId), gt(authSessionTable.expiresAt, now)))
      .orderBy(desc(authSessionTable.createdAt), desc(authSessionTable.id)).limit(limit).offset(offset),
    async deleteSession({ userId, sessionId }) {
      const rows = await db.delete(authSessionTable).where(and(eq(authSessionTable.userId, userId), eq(authSessionTable.id, sessionId)))
        .returning({ id: authSessionTable.id });
      return rows.length > 0;
    },
    async readAuthenticationEvents({ userId, now, limit }) {
      const rows = await db.select({ id: analyticsOutboxTable.id, name: analyticsOutboxTable.eventName,
        occurredAt: analyticsOutboxTable.occurredAt, method: sql<string | null>`json_extract(${analyticsOutboxTable.event}, '$.params.method')` })
        .from(analyticsOutboxTable).innerJoin(analyticsContextTable, eq(analyticsOutboxTable.contextId, analyticsContextTable.id))
        .where(and(eq(analyticsContextTable.userId, userId), isNull(analyticsContextTable.revokedAt),
          gt(analyticsContextTable.purgeAt, now.getTime()), gt(analyticsOutboxTable.diagnosticUntil, now.getTime()),
          inArray(analyticsOutboxTable.eventName, ["sign_up", "login", "email_verified"])))
        .orderBy(desc(analyticsOutboxTable.occurredAt), desc(analyticsOutboxTable.id)).limit(limit);
      return rows.map((row) => ({ ...row, occurredAt: new Date(row.occurredAt),
        method: ANALYTICS_VALUES.method.some((method) => method === row.method) ? row.method : null }));
    },
    readAuthenticationEmails: ({ email, limit }) => db.select({ id: emailMessageTable.id, type: emailMessageTable.activityType,
      createdAt: emailMessageTable.createdAt, acceptedAt: emailMessageTable.acceptedAt, submission: emailMessageTable.submission,
      delivery: emailMessageTable.delivery, failureCode: emailMessageTable.failureCode })
      .from(emailMessageTable).where(and(eq(emailMessageTable.direction, "outbound"), eq(emailMessageTable.purpose, "transactional"),
        eq(emailMessageTable.recipientAddress, email), inArray(emailMessageTable.activityType, ["email-verification", "password-reset"])))
      .orderBy(desc(emailMessageTable.createdAt), desc(emailMessageTable.id)).limit(limit),
  };
}
