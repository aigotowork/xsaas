/** @aiPurpose Resolve typed local and provider identities without broad JSON scans. */
import "server-only";
import { and, eq } from "drizzle-orm";
import { billingBucketTable, billingFulfillmentTable, billingGrantTable, billingOperationTable, billingPaymentFactTable, billingPurchaseTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";

import type { BillingReadContext } from "./read-context";
import { targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingObjectLookupInput, BillingObjectReference } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { queryScopeCondition } from "./query-conditions";
import { queryPage } from "@xsaas/saas-server/modules/billing/queries/common.ts";

/** @aiPurpose Resolve typed stored identities under a declared scope. @aiUsage Provider coverage describes retained local links, not remote absence. */
export async function lookupBillingObject({ input, context }: { input: BillingObjectLookupInput; context: BillingReadContext }) {
  if (input.selector.kind === "provider") { throw new Error("billing_local_selector_required"); }
  const selector = input.selector;
  const items: BillingObjectReference[] = [];
  if (selector.kind === "fact") {
    const row = await context.db.select({ fact: billingPaymentFactTable, purchase: billingPurchaseTable }).from(billingPaymentFactTable)
      .innerJoin(billingPurchaseTable, eq(billingPurchaseTable.id, billingPaymentFactTable.purchaseId))
      .where(and(eq(billingPaymentFactTable.id, selector.id), queryScopeCondition({ scope: input.scope, columns: billingPurchaseTable }))).get();
    if (row) {
      items.push({ kind: "fact", id: row.fact.id, purchaseId: row.purchase.id, target: targetFromRow(row.purchase) });
    }
  } else {
    const selection = {
      purchase: { table: billingPurchaseTable, id: billingPurchaseTable.id },
      fulfillment: { table: billingFulfillmentTable, id: billingFulfillmentTable.id },
      operation: { table: billingOperationTable, id: billingOperationTable.operationId },
      grant: { table: billingGrantTable, id: billingGrantTable.grantId },
      bucket: { table: billingBucketTable, id: billingBucketTable.bucketId },
    }[selector.kind];
    const row = await context.db.select({ id: selection.id, scopeKey: selection.table.scopeKey, workspaceId: selection.table.workspaceId,
      resourceKind: selection.table.resourceKind, resourceId: selection.table.resourceId }).from(selection.table)
      .where(and(eq(selection.id, selector.id), queryScopeCondition({ scope: input.scope, columns: selection.table }))).get();
    if (row) {
      items.push({ kind: selector.kind, id: row.id, target: targetFromRow(row), purchaseId: selector.kind === "purchase" ? row.id : null });
    }
  }
  return queryPage({ rows: items, input, collection: "object_lookup", now: context.now, position: (row) => ({ time: 0, id: row.id }) });
}
