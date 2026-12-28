/** @aiPurpose Persist bounded provider ownership facts and optimistic payment-history checkpoints. */
import "server-only";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { commercePaymentHistoryTable as histories, promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { teamTable } from "@xsaas/app/db/schema.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { BillingProviderFactsRepo } from "./contracts";
import { toPurchaseSnapshot } from "./purchase";
export function createBillingProviderFactsRepo({ db }: { db: DrizzleD1Database }): BillingProviderFactsRepo {
  return {
    async findPurchase({ scope, subscriptionId, sessionId, purchaseId }) {
      const row = await db.select().from(purchases).where(and(eq(purchases.provider, scope.provider), eq(purchases.accountId, scope.accountId), eq(purchases.providerMode, scope.mode),
        subscriptionId ? eq(purchases.subscriptionId, subscriptionId) : or(sessionId ? eq(purchases.checkoutSessionId, sessionId) : undefined, purchaseId ? eq(purchases.id, purchaseId) : undefined))).get();
      return row ? toPurchaseSnapshot(row) : null;
    },
    async findOwnerTeam(input) {
      return await db.select({ id: teamTable.id, personalOwnerId: teamTable.personalOwnerId, stripeCustomerId: teamTable.stripeCustomerId }).from(teamTable)
        .where("workspaceId" in input ? eq(teamTable.id, input.workspaceId) : "customerId" in input ? eq(teamTable.stripeCustomerId, input.customerId) : eq(teamTable.personalOwnerId, input.buyerId)).get() ?? null;
    },
    listAdmissions: ({ providerObjectId }) => db.select().from(admissions).where(eq(admissions.providerObjectId, providerObjectId)).limit(2),
    listPaidFacts: ({ purchaseId }) => db.select({ id: facts.id, purchaseId: facts.purchaseId, fact: facts.fact, processedAt: facts.processedAt }).from(facts).where(and(eq(facts.purchaseId, purchaseId), eq(facts.status, "paid"))),
    listReversalFacts: ({ scope, paymentIntentId, invoiceIds, limit }) => db.select({ id: facts.id, purchaseId: facts.purchaseId, fact: facts.fact, processedAt: facts.processedAt }).from(facts)
      .where(and(eq(facts.provider, scope.provider), eq(facts.accountId, scope.accountId), eq(facts.providerMode, scope.mode), eq(facts.status, "paid"),
        or(eq(facts.coverageKey, paymentIntentId), sql`json_extract(${facts.fact}, '$.invoiceId') IN (SELECT value FROM json_each(${JSON.stringify(invoiceIds)}))`))).limit(limit),
    async readHistory(input) {
      const row = await db.select().from(histories).where(historyWhere(input)).get();
      return row ? { scope: input.scope, buyerId: row.buyerId, customerIds: row.customerIds, customerIndex: row.customerIndex, scanId: row.scanId,
        stage: row.stage, cursor: row.cursor, startedAt: row.startedAt, completeThrough: row.completeThrough, reviewReason: row.reviewReason, updatedAt: row.updatedAt } : null;
    },
    listBuyerCustomers: ({ workspaceId, scope, limit }) => db.select({ customerId: purchases.customerId }).from(purchases)
      .where(and(eq(purchases.workspaceId, workspaceId), eq(purchases.accountId, scope.accountId), eq(purchases.providerMode, scope.mode))).groupBy(purchases.customerId).limit(limit),
    async initializeHistory({ history, restart }) {
      const { scope, ...values } = history;
      const record = { ...values, provider: scope.provider, accountId: scope.accountId, providerMode: scope.mode };
      if (restart) { await db.update(histories).set(record).where(historyWhere({ buyerId: history.buyerId, scope })); }
      else { await db.insert(histories).values(record).onConflictDoNothing(); }
    },
    async checkpointHistory({ expected, checkpoint }) {
      await db.update(histories).set(checkpoint).where(and(historyWhere({ buyerId: expected.buyerId, scope: expected.scope }),
        eq(histories.scanId, expected.scanId), eq(histories.stage, expected.stage), eq(histories.customerIndex, expected.customerIndex), expected.cursor ? eq(histories.cursor, expected.cursor) : isNull(histories.cursor)));
    },
  };
}
function historyWhere({ buyerId, scope }: { buyerId: string; scope: ProviderScope }) {
  return and(eq(histories.buyerId, buyerId), eq(histories.provider, scope.provider), eq(histories.accountId, scope.accountId), eq(histories.providerMode, scope.mode));
}
