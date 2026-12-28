import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { analyticsContextTable as contexts, analyticsSourceContextTable as sources } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import { ANALYTICS_DELIVERY } from "@xsaas/saas-server/modules/analytics/policy/index.ts";
import type { AnalyticsContextRepo } from "./contracts";

export function createAnalyticsContextRepo({ db }: { db: ReturnType<typeof getDB> }): AnalyticsContextRepo {
  return { syncAtomically, getId, find, bindUserIfAnonymous, read, revoke, bindSource, readSource };

  async function syncAtomically(input: Parameters<AnalyticsContextRepo["syncAtomically"]>[0]) {
    const { now, token } = input;
    const insert = db.insert(contexts).values({
      token, userId: input.userId, clientId: input.clientId, sessionId: input.sessionId ?? null,
      consentRevision: input.consentRevision, capturedAt: now, expiresAt: now + ANALYTICS_LIMITS.contextAgeMs,
      revokedAt: null, purgeAt: now + ANALYTICS_DELIVERY.receiptMs,
    }).onConflictDoNothing({ target: contexts.token });
    if (input.previousHash) {
      // D1 batch is atomic: a failed old-token revocation also rolls back the fresh capability.
      await db.batch([insert, db.insert(contexts).values({ token: input.previousHash, userId: null, clientId: null,
        sessionId: null, consentRevision: "revoked", capturedAt: now, expiresAt: now, revokedAt: now,
        purgeAt: now + ANALYTICS_DELIVERY.receiptMs,
      }).onConflictDoUpdate({ target: contexts.token, set: {
        revokedAt: now, userId: null, clientId: null, sessionId: null, expiresAt: now,
      } })]);
    } else {
      await insert;
    }
    const row = await db.select({ id: contexts.id }).from(contexts).where(and(
      eq(contexts.token, token), isNull(contexts.revokedAt), gt(contexts.expiresAt, now),
      eq(contexts.consentRevision, input.consentRevision),
      input.userId === null ? isNull(contexts.userId) : eq(contexts.userId, input.userId),
    )).get();
    return row?.id ?? null;
  }

  async function getId({ token, userId, now }: Parameters<AnalyticsContextRepo["getId"]>[0]) {
    const row = await db.select({ id: contexts.id }).from(contexts).where(and(
      eq(contexts.token, token), isNull(contexts.revokedAt), gt(contexts.expiresAt, now),
      userId === null ? isNull(contexts.userId) : eq(contexts.userId, userId),
    )).get();
    return row?.id ?? null;
  }

  async function find(contextId: string) {
    return await db.select().from(contexts).where(eq(contexts.id, contextId)).get() ?? null;
  }

  async function bindUserIfAnonymous({ contextId, userId, now }: Parameters<AnalyticsContextRepo["bindUserIfAnonymous"]>[0]) {
    const [bound] = await db.update(contexts).set({ userId }).where(and(
      eq(contexts.id, contextId), isNull(contexts.userId), isNull(contexts.revokedAt), gt(contexts.expiresAt, now),
    )).returning({ id: contexts.id });
    return Boolean(bound);
  }

  async function read({ contextId, now }: Parameters<AnalyticsContextRepo["read"]>[0]) {
    const row = await db.select().from(contexts).where(and(
      eq(contexts.id, contextId), isNull(contexts.revokedAt), gt(contexts.expiresAt, now),
    )).get();
    if (!row?.clientId) {
      return null;
    }
    return {
      clientId: row.clientId,
      ...(row.sessionId ? { sessionId: row.sessionId } : {}),
      capturedAt: row.capturedAt,
      expiresAt: row.expiresAt,
      consentRevision: row.consentRevision,
    };
  }

  async function revoke({ token, now }: Parameters<AnalyticsContextRepo["revoke"]>[0]) {
    await db.insert(contexts).values({ token, userId: null, clientId: null, sessionId: null,
        consentRevision: "revoked", capturedAt: now, expiresAt: now, revokedAt: now, purgeAt: now + ANALYTICS_DELIVERY.receiptMs,
      }).onConflictDoUpdate({ target: contexts.token, set: { revokedAt: now, userId: null, clientId: null, sessionId: null, expiresAt: now } });
  }

  async function bindSource({ sourceKey, contextId, now }: Parameters<AnalyticsContextRepo["bindSource"]>[0]) {
    const context = await db.select({ expiresAt: contexts.expiresAt }).from(contexts).where(and(eq(contexts.id, contextId), isNull(contexts.revokedAt), gt(contexts.expiresAt, now))).get();
    if (context) {
      await db.insert(sources).values({ sourceKey, contextId, expiresAt: context.expiresAt }).onConflictDoNothing({ target: sources.sourceKey });
    }
  }

  async function readSource({ sourceKey, now }: Parameters<AnalyticsContextRepo["readSource"]>[0]) {
    const row = await db.select({ contextId: sources.contextId }).from(sources).where(and(eq(sources.sourceKey, sourceKey), gt(sources.expiresAt, now))).get();
    return row?.contextId ?? null;
  }
}
