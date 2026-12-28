/** @aiPurpose Read Billing source assets from one injected primary D1 session. */
import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingBucketTable as buckets, billingGrantTable as grants } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";

import type { BillingSourceAssetRepo } from "./contracts";

/** @aiPurpose Create Billing source-asset persistence for the current request or task. @aiUsage The caller owns the D1 session lifetime. */
export function createBillingSourceAssetRepo({ db }: { db: DrizzleD1Database }): BillingSourceAssetRepo {
  return {
    async listPromotionSourceAssets({ rewardIds }) {
      const rows = await db.select({ sourceId: grants.sourceId, amount: grants.amount, startsAt: grants.startsAt,
        expiresAt: grants.expiresAt, revokedAt: grants.revokedAt, reversed: buckets.reversed })
        .from(grants).leftJoin(buckets, eq(buckets.grantId, grants.grantId))
        .where(and(eq(grants.sourceKind, "promotion"), inArray(grants.sourceId, rewardIds)));
      return rows.map((row) => ({ ...row, reversed: row.reversed ?? 0 }));
    },
  };
}
