/** @aiPurpose Load one bounded original monetary snapshot population for authorized purchases. */
import "server-only";
import { desc, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { commercePaymentSnapshotTable as snapshots } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { PurchaseOrderSnapshotRepo } from "./contracts";
const MAX_ORDER_SNAPSHOT_ROWS = 5000;
export function createPurchaseOrderSnapshotRepo({ db }: { db: DrizzleD1Database }): PurchaseOrderSnapshotRepo {
  return { async load({ purchases: authorized }) {
      const scopes = JSON.stringify(authorized.map((purchase) => ({ purchaseId: purchase.id, workspaceId: purchase.target.workspaceId,
        provider: purchase.binding.provider, accountId: purchase.binding.accountId, mode: purchase.binding.mode })));
      // A single JSON parameter keeps a 100-purchase page within D1's bound-parameter limit.
      const rows = await db.select({ snapshot: snapshots.snapshot }).from(snapshots).where(sql`exists (
        select 1 from json_each(${scopes}) as authorized
        where json_extract(authorized.value, '$.purchaseId') = json_extract(${snapshots.snapshot}, '$.purchaseId')
          and json_extract(authorized.value, '$.workspaceId') = ${snapshots.workspaceId}
          and json_extract(authorized.value, '$.provider') = ${snapshots.provider}
          and json_extract(authorized.value, '$.accountId') = ${snapshots.accountId}
          and json_extract(authorized.value, '$.mode') = ${snapshots.providerMode}
      )`).orderBy(desc(snapshots.observedAt), desc(snapshots.id)).limit(MAX_ORDER_SNAPSHOT_ROWS + 1);
      return { snapshots: rows.slice(0, MAX_ORDER_SNAPSHOT_ROWS).map((row) => row.snapshot), complete: rows.length <= MAX_ORDER_SNAPSHOT_ROWS };
  } };
}
