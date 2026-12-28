/** @aiPurpose Page the exact durable allocation source chain without multiplying operation amounts. */
import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { billingAllocationTable, billingBucketTable, billingGrantTable, billingOperationTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingReadContext } from "./read-context";
import { bucketRecord as bucketFromRow, grantRecord as grantFromRow } from "./ledger-mapping";

import { queryCursorCondition, queryScopeCondition } from "./query-conditions";
import { queryLimit, queryPage } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { AllocationQueryInput, OperationAllocation } from "@xsaas/saas-server/modules/billing/queries/allocations/contracts.ts";

/** @aiPurpose Trace each allocation through a unique bucket and grant. @aiUsage Authorized operation detail; amounts retain their own units. */
export async function listOperationAllocations({ input, context }: {
  input: AllocationQueryInput;
  context: BillingReadContext;
}): Promise<BillingQueryPage<OperationAllocation>> {
  const parsed = input;
  const rows = await context.db.select({ allocation: billingAllocationTable, bucket: billingBucketTable,
    grant: billingGrantTable, operationCreatedAt: billingOperationTable.createdAt }).from(billingAllocationTable)
    .innerJoin(billingOperationTable, eq(billingOperationTable.operationId, billingAllocationTable.operationId))
    .innerJoin(billingBucketTable, and(eq(billingBucketTable.bucketId, billingAllocationTable.bucketId), eq(billingBucketTable.scopeKey, billingOperationTable.scopeKey)))
    .innerJoin(billingGrantTable, and(eq(billingGrantTable.grantId, billingBucketTable.grantId), eq(billingGrantTable.scopeKey, billingOperationTable.scopeKey)))
    .where(and(eq(billingAllocationTable.operationId, parsed.operationId),
      queryScopeCondition({ scope: parsed.scope, columns: billingOperationTable }),
      queryCursorCondition({ input: parsed, collection: "operation_allocations", order: billingOperationTable.createdAt, id: billingAllocationTable.bucketId }),
    )).orderBy(desc(billingOperationTable.createdAt), desc(billingAllocationTable.bucketId)).limit(queryLimit(parsed) + 1);
  const page = queryPage({ rows, input: parsed, collection: "operation_allocations", now: context.now,
    position: (row) => ({ time: row.operationCreatedAt, id: row.allocation.bucketId }) });
  return { ...page, items: page.items.map((row) => ({ ...row.allocation, bucket: bucketFromRow(row.bucket), grant: grantFromRow(row.grant) })) };
}
