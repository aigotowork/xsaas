/** @aiPurpose Immutable payment intake, guarded purchase projection and bounded recovery reads. */
import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { BillingDatabase } from "./database";
import { billingPaymentFactTable as facts, billingPurchaseTable as purchases, billingFulfillmentTable as effects } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingPaymentsRepo } from "./contracts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { toPurchaseSnapshot } from "./purchase";
import { commitBillingChange } from "./events";
export function createBillingPaymentsRepo({ db }: { db: BillingDatabase }): BillingPaymentsRepo {
  return {
    async findPurchase({ fact }) {
      const row = await db.select().from(purchases).where(and(eq(purchases.provider, fact.provider), eq(purchases.accountId, fact.accountId), eq(purchases.providerMode, fact.mode),
        or(fact.checkoutSessionId ? eq(purchases.checkoutSessionId, fact.checkoutSessionId) : undefined,
          fact.subscriptionId && fact.subscriptionItemId ? and(eq(purchases.subscriptionId, fact.subscriptionId), eq(purchases.subscriptionItemId, fact.subscriptionItemId)) : undefined))).get();
      return row ? toPurchaseSnapshot(row) : null;
    },
    async intake({ purchaseId, fact, event, now }) {
      const intake = db.insert(facts).values({ purchaseId, provider: fact.provider, accountId: fact.accountId, providerMode: fact.mode,
        eventId: fact.eventId, objectId: fact.objectId, coverageKey: fact.coverageKey, status: fact.status, coverageStart: fact.coverageStart,
        coverageEnd: fact.coverageEnd, anchor: fact.anchor, occurredAt: fact.occurredAt, fact, createdAt: now }).onConflictDoNothing().toSQL();
      await commitBillingChange({ db, mutations: [intake], event });
      return await db.select({ id: facts.id, purchaseId: facts.purchaseId, fact: facts.fact, processedAt: facts.processedAt }).from(facts)
        .where(and(eq(facts.provider, fact.provider), eq(facts.accountId, fact.accountId), eq(facts.providerMode, fact.mode), eq(facts.eventId, fact.eventId), eq(facts.objectId, fact.objectId))).get() ?? null;
    },
    listCoverage: ({ purchaseId, coverageKey }) => db.select({ id: facts.id, purchaseId: facts.purchaseId, fact: facts.fact, processedAt: facts.processedAt }).from(facts).where(and(eq(facts.purchaseId, purchaseId), eq(facts.coverageKey, coverageKey))),
    async projectPurchase({ purchaseId, fact, cancelAt, now }) {
      const cutoff = sql`coalesce(min(${purchases.cancelAt}, ${cancelAt}), ${purchases.cancelAt}, ${cancelAt})`;
      const [projected] = await db.update(purchases).set({ status: purchaseStatusProjection({ purchaseId, cutoff, now }), customerId: fact.customerId,
        subscriptionId: sql`coalesce(${purchases.subscriptionId}, ${fact.subscriptionId ?? null})`,
        subscriptionItemId: sql`coalesce(${purchases.subscriptionItemId}, ${fact.subscriptionItemId ?? null})`, cancelAt: cutoff, updatedAt: now }).where(eq(purchases.id, purchaseId)).returning();
      return toPurchaseSnapshot(projected);
    },
    async listDue({ target, now, limit }) {
      const rows = await db.select({ fact: facts.fact }).from(facts).innerJoin(purchases, eq(facts.purchaseId, purchases.id)).where(and(isNull(facts.processedAt),
        target ? eq(purchases.scopeKey, targetKey(target)) : undefined, or(isNull(facts.nextAttemptAt), lte(facts.nextAttemptAt, now))))
        .orderBy(asc(facts.nextAttemptAt), asc(facts.createdAt), asc(facts.id)).limit(limit);
      return rows.map((row) => row.fact);
    },
    async markProcessed({ factId, now }) { await db.update(facts).set({ processedAt: now, nextAttemptAt: null }).where(eq(facts.id, factId)); },
    async deferFact({ factId, nextAttemptAt, resetProcessed }) { await db.update(facts).set({ nextAttemptAt, ...(resetProcessed ? { processedAt: null } : {}) }).where(eq(facts.id, factId)); },
    async cancelFutureEffects({ purchaseId, cancelAt, now }) {
      await db.update(effects).set({ status: "canceled", code: "subscription_canceled", updatedAt: now }).where(and(eq(effects.sourceId, purchaseId), gte(effects.dueAt, cancelAt), inArray(effects.status, ["scheduled", "pending", "processing", "retry_wait", "blocked"])));
    },
    async cancelEffect({ fulfillmentId, code, now }) { await db.update(effects).set({ status: "canceled", code, updatedAt: now }).where(eq(effects.id, fulfillmentId)); },
  };
}
function purchaseStatusProjection({ purchaseId, cutoff, now }: { purchaseId: string; cutoff: ReturnType<typeof sql>; now: number }) {
  return sql`CASE WHEN ${cutoff} IS NOT NULL AND ${cutoff} <= ${now} THEN 'canceled'
    WHEN EXISTS (SELECT 1 FROM billing_payment_fact AS paid WHERE paid."purchaseId" = ${purchaseId} AND paid.status = 'paid'
      AND NOT EXISTS (SELECT 1 FROM billing_payment_fact AS reversal WHERE reversal."purchaseId" = paid."purchaseId"
        AND reversal."coverageKey" = paid."coverageKey" AND reversal.status IN ('refunded', 'disputed'))) THEN 'paid'
    ELSE coalesce((SELECT status FROM billing_payment_fact WHERE "purchaseId" = ${purchaseId} AND status IN ('refunded', 'disputed')
      ORDER BY "occurredAt" DESC, id DESC LIMIT 1), 'pending') END`;
}
