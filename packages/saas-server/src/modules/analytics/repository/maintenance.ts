import "server-only";
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { analyticsContextTable as contexts, analyticsOutboxTable as outbox, analyticsSourceContextTable as sources } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import { ANALYTICS_ACTIVE_DELIVERY_STATES, selectAnalyticsRetry } from "@xsaas/saas-server/modules/analytics/policy/index.ts";
import type { AnalyticsOutboxRepo } from "./contracts";

export function createAnalyticsSweep({ db }: { db: ReturnType<typeof getDB> }): AnalyticsOutboxRepo["sweep"] {
  return async function sweep({ now: timestamp, limit: pageSize, enabled }) {
    const expiredClaims = await db.select({ id: outbox.id, attempts: outbox.attempts, occurredAt: outbox.occurredAt })
      .from(outbox).where(and(inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES), lte(outbox.claimUntil, timestamp)))
      .limit(pageSize);
    for (const record of expiredClaims) {
      const retry = selectAnalyticsRetry({ attempts: record.attempts, occurredAt: record.occurredAt, now: timestamp, unknown: true });
      await db.update(outbox).set({ state: retry.state, reason: retry.reason, nextAttemptAt: retry.nextAttemptAt,
        claimToken: null, claimUntil: null, dispatchAfter: null,
        ...(retry.nextAttemptAt === null ? { event: null } : {}), updatedAt: timestamp,
      }).where(and(eq(outbox.id, record.id), lte(outbox.claimUntil, timestamp)));
    }

    if (!enabled) {
      const pending = await db.select({ id: outbox.id }).from(outbox).where(and(
        inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES), isNotNull(outbox.nextAttemptAt),
        or(isNull(outbox.claimUntil), lte(outbox.claimUntil, timestamp)),
      )).limit(pageSize);
      if (pending.length > 0) {
        await db.update(outbox).set({ state: sql`CASE WHEN ${outbox.state} = 'unknown' THEN 'unknown' ELSE 'skipped' END`, reason: "configuration_unavailable", event: null,
          nextAttemptAt: null, dispatchAfter: null, claimToken: null, claimUntil: null, updatedAt: timestamp,
        }).where(and(inArray(outbox.id, pending.map(({ id }) => id)), inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES),
          or(isNull(outbox.claimUntil), lte(outbox.claimUntil, timestamp))));
      }
    }

    const expiredEvents = await db.select({ id: outbox.id }).from(outbox).where(and(
      inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES), isNotNull(outbox.nextAttemptAt),
      lte(outbox.occurredAt, timestamp - ANALYTICS_LIMITS.eventAgeMs),
      or(isNull(outbox.claimUntil), lte(outbox.claimUntil, timestamp)),
    )).orderBy(asc(outbox.occurredAt)).limit(pageSize);
    if (expiredEvents.length > 0) {
      await db.update(outbox).set({ state: sql`CASE WHEN ${outbox.state} = 'unknown' THEN 'unknown' ELSE 'expired' END`, reason: "expired_event", event: null,
        nextAttemptAt: null, dispatchAfter: null, claimToken: null, claimUntil: null, updatedAt: timestamp,
      }).where(and(inArray(outbox.id, expiredEvents.map(({ id }) => id)),
        inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES), or(isNull(outbox.claimUntil), lte(outbox.claimUntil, timestamp))));
    }

    const expiredContexts = await db.select({ id: contexts.id }).from(contexts)
      .where(and(lte(contexts.expiresAt, timestamp), isNotNull(contexts.clientId)))
      .orderBy(asc(contexts.expiresAt)).limit(pageSize);
    if (expiredContexts.length > 0) {
      await db.update(contexts).set({ clientId: null, sessionId: null, userId: null })
        .where(inArray(contexts.id, expiredContexts.map(({ id }) => id)));
    }

    const oldDiagnostics = await db.select({ id: outbox.id }).from(outbox).where(and(
      lte(outbox.diagnosticUntil, timestamp), gt(outbox.purgeAt, timestamp),
      or(isNotNull(outbox.event), isNotNull(outbox.contextId), isNotNull(outbox.consentRevision)),
    )).orderBy(asc(outbox.diagnosticUntil)).limit(pageSize);
    if (oldDiagnostics.length > 0) {
      await db.update(outbox).set({ event: null, contextId: null, consentRevision: null })
        .where(inArray(outbox.id, oldDiagnostics.map(({ id }) => id)));
    }
    const expiredSources = await db.select({ id: sources.id }).from(sources).where(lte(sources.expiresAt, timestamp)).limit(pageSize);
    if (expiredSources.length > 0) {
      await db.delete(sources).where(inArray(sources.id, expiredSources.map(({ id }) => id)));
    }
    const purgeOutbox = await db.select({ id: outbox.id }).from(outbox).where(lte(outbox.purgeAt, timestamp)).limit(pageSize);
    const purgeContexts = await db.select({ id: contexts.id }).from(contexts).where(lte(contexts.purgeAt, timestamp)).limit(pageSize);
    await db.batch([
      db.delete(outbox).where(inArray(outbox.id, purgeOutbox.map(({ id }) => id))),
      db.delete(contexts).where(inArray(contexts.id, purgeContexts.map(({ id }) => id))),
    ]);
    if (!enabled) {
      return [];
    }
    const due = await db.select({ id: outbox.id }).from(outbox).where(and(
      inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES), lte(outbox.nextAttemptAt, timestamp),
      or(isNull(outbox.dispatchAfter), lte(outbox.dispatchAfter, timestamp)),
      or(isNull(outbox.claimUntil), lte(outbox.claimUntil, timestamp)),
    )).orderBy(asc(outbox.nextAttemptAt)).limit(pageSize);
    return due.map(({ id }) => id);
  };
}
