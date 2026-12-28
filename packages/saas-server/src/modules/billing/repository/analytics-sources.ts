/** @aiPurpose Read bounded Billing payment and checkout facts for Analytics recovery. */
import "server-only";
import { and, asc, eq, gt, gte, inArray, isNotNull, lte, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { toBillingPurchase } from "./purchase";
import type { BillingAnalyticsSourcesRepo } from "./contracts";

/** @aiPurpose Create read-only Billing source queries for a supplied D1 session. @aiUsage The analytics caller owns the time window and pagination limit. */
export function createBillingAnalyticsSourcesRepo({ db }: { db: DrizzleD1Database }): BillingAnalyticsSourcesRepo {
  return {
    async listPaymentFacts({ scope, since, until, limit, cursor }) {
      const rows = await db.select({ receipt: facts, purchase: purchases }).from(facts)
        .innerJoin(purchases, eq(facts.purchaseId, purchases.id)).where(and(
          eq(facts.providerMode, scope.mode), scope.accountId ? eq(facts.accountId, scope.accountId) : undefined,
          inArray(facts.status, ["paid", "refunded", "canceled"]),
          gte(facts.occurredAt, since), lte(facts.occurredAt, until),
          cursor ? or(gt(facts.occurredAt, cursor.occurredAt), and(eq(facts.occurredAt, cursor.occurredAt), gt(facts.id, cursor.id))) : undefined,
        )).orderBy(asc(facts.occurredAt), asc(facts.id)).limit(limit);
      return rows.map(({ receipt, purchase }) => ({ accountId: purchase.accountId, id: receipt.id,
        occurredAt: receipt.occurredAt, fact: receipt.fact, purchase: toBillingPurchase(purchase) }));
    },
    async listCheckouts({ scope, since, until, limit, cursor }) {
      const rows = await db.select().from(purchases).where(and(
        isNotNull(purchases.checkoutSessionId), isNotNull(purchases.checkoutUrl),
        eq(purchases.providerMode, scope.mode), scope.accountId ? eq(purchases.accountId, scope.accountId) : undefined,
        gte(purchases.updatedAt, since), lte(purchases.updatedAt, until),
        cursor ? or(gt(purchases.updatedAt, cursor.occurredAt), and(eq(purchases.updatedAt, cursor.occurredAt), gt(purchases.id, cursor.id))) : undefined,
      )).orderBy(asc(purchases.updatedAt), asc(purchases.id)).limit(limit);
      return rows.map((purchase) => ({ accountId: purchase.accountId, purchase: toBillingPurchase(purchase), updatedAt: purchase.updatedAt }));
    },
    readOriginals({ purchaseId, coverageKey, limit }) {
      return db.select({ purchaseId: facts.purchaseId, fact: facts.fact }).from(facts).where(and(
        eq(facts.purchaseId, purchaseId), eq(facts.coverageKey, coverageKey), eq(facts.status, "paid"),
      )).limit(limit);
    },
  };
}
