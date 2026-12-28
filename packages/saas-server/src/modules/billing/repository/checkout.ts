/** @aiPurpose Persist original purchases and the atomic checkout recovery graph. */
import "server-only";
import { and, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import type { BillingDatabase } from "./database";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts, billingFulfillmentTable as deliveries, billingCommerceRequestTable as requests } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { canonical, targetFields, targetFromRow, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingCheckoutRepo } from "./contracts";
import { toPurchaseSnapshot } from "./purchase";
import { buildCheckoutLinkWrites } from "./checkout-links";
import { buildBillingEvent } from "./ledger-statements";
const CHECKOUT_LINK_RECOVERY_SCOPE_KEY = "checkout-link-recovery";

export function createBillingCheckoutRepo({ db }: { db: BillingDatabase }): BillingCheckoutRepo {
  return {
    async readByRequest({ target, requestKey }) {
      const row = await db.select().from(purchases).where(and(eq(purchases.scopeKey, targetKey(target)), eq(purchases.requestKey, requestKey))).get();
      return row ? toPurchaseSnapshot(row) : null;
    },
    async getPurchase({ purchaseId, target }) {
      const row = await db.select().from(purchases).where(and(eq(purchases.id, purchaseId), target ? eq(purchases.scopeKey, targetKey(target)) : undefined)).get();
      return row ? toPurchaseSnapshot(row) : null;
    },
    async createPurchase({ command, binding, discountSnapshot, scope, customerId, now }) {
      const [created] = await db.insert(purchases).values({ ...targetFields(command.target), actorId: command.actorId, reason: "checkout", requestKey: command.requestKey,
        requestPayload: canonical(command), productId: command.productRef.id, productRevision: command.productRef.revision, bindingSnapshot: binding,
        discountSnapshot, quantity: command.quantity, provider: scope.provider, accountId: scope.accountId, providerMode: scope.mode, status: "pending", customerId, createdAt: now, updatedAt: now }).onConflictDoNothing().returning({ id: purchases.id });
      return created?.id;
    },
    async readAdmission({ purchase }) {
      return await db.select().from(admissions).where(and(eq(admissions.scopeKey, targetKey(purchase.target)), eq(admissions.requestKey, "native:" + purchase.requestKey))).get() ?? null;
    },
    async linkCheckout({ purchase, admission, link, now }) {
      const writes = buildCheckoutLinkWrites({ db, snapshot: purchase, admission, link, now });
      await db.$client.batch(writes.map((write) => db.$client.prepare(write.sql).bind(...write.params)));
      const row = await db.select().from(purchases).where(eq(purchases.id, purchase.id)).get();
      return row ? toPurchaseSnapshot(row) : null;
    },
    async listPurchases({ target, limit, after }) {
      const rows = await db.select().from(purchases).where(and(eq(purchases.scopeKey, targetKey(target)),
        after ? or(lt(purchases.createdAt, after.time), and(eq(purchases.createdAt, after.time), lt(purchases.id, after.id))) : undefined))
        .orderBy(desc(purchases.createdAt), desc(purchases.id)).limit(limit);
      return rows.map(toPurchaseSnapshot);
    },
    listPurchaseFacts: async ({ purchaseIds }) => purchaseIds.length ? db.select({ id: facts.id, purchaseId: facts.purchaseId, fact: facts.fact, processedAt: facts.processedAt }).from(facts).where(inArray(facts.purchaseId, sql`(select value from json_each(${JSON.stringify(purchaseIds)}))`)) : [],
    listDeliveries: async ({ purchaseIds }) => purchaseIds.length ? db.select({ sourceId: deliveries.sourceId, status: deliveries.status }).from(deliveries).where(inArray(deliveries.sourceId, sql`(select value from json_each(${JSON.stringify(purchaseIds)}))`)) : [],
    async paymentSummary({ purchase }) {
      const summary = await db.select({ count: sql<number>`count(*)`,
        unprocessed: sql<number>`coalesce(sum(CASE WHEN ${facts.processedAt} IS NULL THEN 1 ELSE 0 END), 0)`,
        paymentIntentId: sql<string | null>`min(json_extract(${facts.fact}, '$.paymentIntentId'))` }).from(facts)
        .where(and(eq(facts.purchaseId, purchase.id), eq(facts.provider, purchase.providerScope.provider), eq(facts.accountId, purchase.providerScope.accountId), eq(facts.providerMode, purchase.providerScope.mode))).get();
      return { count: summary?.count ?? 0, unprocessed: summary?.unprocessed ?? 0, paymentIntentId: summary?.paymentIntentId ?? null };
    },
    async readRecoveryReceipt({ requestKey }) {
      const row = await db.select().from(requests).where(and(eq(requests.scopeKey, CHECKOUT_LINK_RECOVERY_SCOPE_KEY), eq(requests.requestKey, requestKey))).get();
      return row ? { parameters: row.parameters, target: targetFromRow(row) } : null;
    },
    async saveRecovery({ target, requestKey, parameters, purchase, admission, link, event, now }) {
      const receipt = db.insert(requests).values({ ...targetFields(target), scopeKey: CHECKOUT_LINK_RECOVERY_SCOPE_KEY, requestKey, parameters, createdAt: now }).toSQL();
      const links = buildCheckoutLinkWrites({ db, snapshot: purchase, admission, link, now });
      const audit = buildBillingEvent(event);
      await db.$client.batch([receipt, ...links, { sql: audit.query, params: audit.values ?? [] }].map((write) => db.$client.prepare(write.sql).bind(...write.params)));
    },
  };
}
