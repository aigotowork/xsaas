/** @aiPurpose Read bounded platform consumption records without running customer recovery or mutations. */
import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { billingOperationTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingReadContext } from "./read-context";
import { operationRecord as operationFromRow } from "./ledger-mapping";

import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { OperationLookupInput, OperationQueryInput } from "@xsaas/saas-server/modules/billing/queries/operations/contracts.ts";

/** @aiPurpose Search one row per operation with filters applied before pagination. @aiUsage Staff wrapper and exception investigation. */
export async function listAdminOperations({ input, context }: {
  input: OperationQueryInput;
  context: BillingReadContext;
}): Promise<BillingQueryPage<UsageOperation>> {
  const parsed = input;
  const table = billingOperationTable;
  const timeField = parsed.timeField ?? "createdAt";
  const order = table[timeField];
  const rows = await context.db.select().from(table).where(and(
    queryScopeCondition({ scope: parsed.scope, columns: table }),
    parsed.operationId ? eq(table.operationId, parsed.operationId) : undefined,
    parsed.correlationId ? eq(table.correlationId, parsed.correlationId) : undefined,
    parsed.businessOperation ? eq(table.businessOperation, parsed.businessOperation) : undefined,
    parsed.meterRef ? and(eq(table.meterId, parsed.meterRef.id), eq(table.meterRevision, parsed.meterRef.revision)) : undefined,
    parsed.state ? eq(table.state, parsed.state) : undefined,
    // An exact immutable ID can be located across history; broad searches retain a bounded window.
    parsed.operationId && !parsed.time ? undefined : queryTimeCondition({ column: order, time: queryWindow({ input: parsed, now: context.now }) }),
    queryCursorCondition({ input: parsed, collection: "operations", order, id: table.operationId }),
  )).orderBy(desc(order), desc(table.operationId)).limit(queryLimit(parsed) + 1);
  return queryPage({ rows: rows.map(operationFromRow), input: parsed, collection: "operations", now: context.now,
    position: (row) => ({ time: row[timeField], id: row.operationId }) });
}

/** @aiPurpose Resolve an operation and its immutable meter revision within an explicit scope. @aiUsage Platform and contextual operation details. */
export async function getAdminOperation({ input, context }: {
  input: OperationLookupInput;
  context: BillingReadContext;
}): Promise<UsageOperation | null> {
  const parsed = input;
  const row = await context.db.select().from(billingOperationTable).where(and(
    eq(billingOperationTable.operationId, parsed.operationId),
    queryScopeCondition({ scope: parsed.scope, columns: billingOperationTable }),
  )).get();
  if (!row) {
    return null;
  }
  const operation = operationFromRow(row);
  return operation;
}
