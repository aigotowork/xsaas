import type { PurchaseOrderSnapshotRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose One bounded snapshot read and safe projection for a purchase-history page. */
import { PURCHASE_ORDER_BATCH_LIMIT, type PurchaseOrderFactsReader } from "./contracts";
import { selectPurchaseOrderFacts } from "./selector";

/** @aiPurpose Create a customer projection reader with an injectable durable-store boundary. @aiUsage Caller authorizes supplied purchases; empty pages skip I/O and duplicate IDs are refused. */
export function createPurchaseOrderFactsReader({ repo }: { repo: PurchaseOrderSnapshotRepo }): PurchaseOrderFactsReader {
  return {
    async read({ purchases }) {
      if (purchases.length > PURCHASE_ORDER_BATCH_LIMIT) {
        throw new Error("purchase_order_batch_limit");
      }
      if (new Set(purchases.map((purchase) => purchase.id)).size !== purchases.length) {
        throw new Error("purchase_order_duplicate_purchase");
      }
      if (purchases.length === 0) {
        return new Map();
      }
      const { snapshots, complete } = await repo.load({ purchases });
      return new Map(purchases.map((purchase) => [purchase.id, selectPurchaseOrderFacts({ purchase, snapshots, complete })]));
    },
  };
}
