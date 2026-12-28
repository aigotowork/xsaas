import "server-only";
import { and, count, eq, gt, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { analyticsOutboxTable as outbox } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { ANALYTICS_ACTIVE_DELIVERY_STATES, ANALYTICS_DELIVERY } from "@xsaas/saas-server/modules/analytics/policy/index.ts";
import type { AnalyticsOutboxRepo } from "./contracts";
import { createAnalyticsSweep } from "./maintenance";

export function createAnalyticsOutboxRepo({ db }: { db: ReturnType<typeof getDB> }): AnalyticsOutboxRepo {
  return {
    async persist(record) {
      await db.insert(outbox).values(record).onConflictDoNothing({ target: [outbox.eventName, outbox.sourceKey] });
      const row = await db.select({ id: outbox.id, nextAttemptAt: outbox.nextAttemptAt, state: outbox.state }).from(outbox)
        .where(and(eq(outbox.eventName, record.eventName), eq(outbox.sourceKey, record.sourceKey))).get();
      return { status: row?.state ?? record.state, recordId: row?.nextAttemptAt !== null && row?.nextAttemptAt !== undefined ? row.id : null };
    },
    claim,
    finish,
    sweep: createAnalyticsSweep({ db }),
    async markDispatched({ recordIds, now }) {
      await db.update(outbox).set({ dispatchAfter: now + ANALYTICS_DELIVERY.dispatchMs, updatedAt: now })
        .where(and(inArray(outbox.id, [...recordIds]), inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES),
          or(isNull(outbox.claimUntil), lte(outbox.claimUntil, now))));
    },
    countStates(now) {
      return db.select({ state: outbox.state, total: count() }).from(outbox)
        .where(gt(outbox.diagnosticUntil, now)).groupBy(outbox.state);
    },
  };

  async function claim({ recordId, claimToken, now }: Parameters<AnalyticsOutboxRepo["claim"]>[0]) {
    const [record] = await db.update(outbox).set({
      state: "unknown", claimToken,
      reason: sql`CASE WHEN ${outbox.claimToken} IS NOT NULL THEN 'transport_unknown' ELSE ${outbox.reason} END`,
      claimUntil: now + ANALYTICS_DELIVERY.claimMs,
      attempts: sql`${outbox.attempts} + 1`, updatedAt: now,
    }).where(and(
      eq(outbox.id, recordId), inArray(outbox.state, ANALYTICS_ACTIVE_DELIVERY_STATES),
      lt(outbox.attempts, ANALYTICS_DELIVERY.maxAttempts), lte(outbox.nextAttemptAt, now),
      or(isNull(outbox.claimUntil), lte(outbox.claimUntil, now)),
    )).returning();
    return record ?? null;
  }

  async function finish({ recordId, claimToken, state, reason, nextAttemptAt = null, now }: Parameters<AnalyticsOutboxRepo["finish"]>[0]): Promise<void> {
    await db.update(outbox).set({
      state, reason, ...(nextAttemptAt === null ? { event: null, contextId: null, consentRevision: null } : {}), nextAttemptAt,
      dispatchAfter: null, claimToken: null, claimUntil: null, updatedAt: now,
    }).where(and(eq(outbox.id, recordId), eq(outbox.claimToken, claimToken)));
  }
}
