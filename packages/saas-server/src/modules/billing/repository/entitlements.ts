/** @aiPurpose Read entitlement source facts without evaluating access policy. */
import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { teamTable } from "@xsaas/app/db/schema.ts";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingEntitlementRepo } from "./contracts";
import { toBillingPurchase } from "./purchase";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
export function createBillingEntitlementRepo({ db }: { db: DrizzleD1Database }): BillingEntitlementRepo {
  return {
    async readLegacyTeam({ workspaceId }) {
      return await db.select({ subscriptionPlanId: teamTable.subscriptionPlanId, subscriptionStatus: teamTable.subscriptionStatus,
        planExpiresAt: teamTable.planExpiresAt, subscriptionAddonIds: teamTable.subscriptionAddonIds, subscriptionInterval: teamTable.subscriptionInterval })
        .from(teamTable).where(eq(teamTable.id, workspaceId)).get() ?? null;
    },
    async listPaidPurchases({ target }) {
      const rows = await db.select().from(purchases).where(and(eq(purchases.scopeKey, targetKey(target)), eq(purchases.status, "paid")));
      if (rows.length === 0) {
        return [];
      }
      // A single JSON parameter keeps any number of paid purchases within D1's 100-variable limit.
      const purchaseIds = JSON.stringify(rows.map((row) => row.id));
      const receipts = await db.select({ purchaseId: facts.purchaseId, fact: facts.fact })
        .from(facts)
        .where(inArray(facts.purchaseId, sql`(select value from json_each(${purchaseIds}))`));
      const factsByPurchase = new Map<string, typeof receipts[number]["fact"][]>();
      for (const receipt of receipts) {
        const list = factsByPurchase.get(receipt.purchaseId) ?? [];
        list.push(receipt.fact);
        factsByPurchase.set(receipt.purchaseId, list);
      }
      return rows.map((row) => ({
        purchase: toBillingPurchase(row),
        facts: factsByPurchase.get(row.id) ?? [],
      }));
    },
  };
}
