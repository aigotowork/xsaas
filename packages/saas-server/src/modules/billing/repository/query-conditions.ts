/** @aiPurpose Map scoped Billing read intents into indexed SQL conditions. */
import { and, eq, isNull, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { queryContinuation } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingQueryInput, BillingQueryScope, BillingQueryTime } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
/** @aiPurpose Select platform, workspace branches or an exact target without implicit inheritance. @aiUsage Pass the native table columns to a staff reader. */
export function queryScopeCondition({ scope, columns }: {
  scope: BillingQueryScope;
  columns: { workspaceId: AnyColumn; resourceKind: AnyColumn; resourceId: AnyColumn; scopeKey?: AnyColumn };
}): SQL | undefined {
  if (scope.kind === "platform") {
    return undefined;
  }
  if (scope.kind === "workspace") {
    if (!scope.includeResources && columns.scopeKey) {
      return eq(columns.scopeKey, targetKey({ workspaceId: scope.workspaceId }));
    }
    return and(eq(columns.workspaceId, scope.workspaceId), scope.includeResources ? undefined : and(isNull(columns.resourceKind), isNull(columns.resourceId)));
  }
  if (columns.scopeKey) {
    return eq(columns.scopeKey, targetKey(scope.target));
  }
  return and(eq(columns.workspaceId, scope.target.workspaceId), scope.target.resource
    ? and(eq(columns.resourceKind, scope.target.resource.kind), eq(columns.resourceId, scope.target.resource.id))
    : and(isNull(columns.resourceKind), isNull(columns.resourceId)));
}

/** @aiPurpose Build a half-open UTC millisecond range. @aiUsage Use numeric storage columns or an explicit millisecond SQL expression. */
export function queryTimeCondition({ column, time }: { column: AnyColumn | SQL; time: BillingQueryTime }): SQL {
  return sql`(${column} >= ${time.from} and ${column} < ${time.until})`;
}

/** @aiPurpose Reject changed query identities and apply a stable descending keyset. @aiUsage Use the same collection, ordering and filters as queryPage. */
export function queryCursorCondition({ input, collection, order, id }: {
  input: BillingQueryInput; collection: string; order: AnyColumn | SQL; id: AnyColumn | SQL;
}): SQL | undefined {
  const position = queryContinuation({ input, collection });
  if (!position) { return undefined; }
  return sql`(${order} < ${position.time} or (${order} = ${position.time} and ${id} < ${position.id}))`;
}

