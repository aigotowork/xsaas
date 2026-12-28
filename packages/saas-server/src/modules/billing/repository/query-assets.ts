/** @aiPurpose Find customer workspaces and project exact current assets using the domain's effective rules. */
import "server-only";
import { and, desc, eq, exists, isNotNull, isNull, or, sql, type AnyColumn } from "drizzle-orm";
import { billingGrantTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";

import type { BillingReadContext } from "./read-context";
import type { GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { grantRecord as grantFromRow } from "./ledger-mapping";

import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingQueryInput, BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { AssetWorkspace, AssetWorkspaceQueryInput } from "@xsaas/saas-server/modules/billing/queries/assets/contracts.ts";

/** @aiPurpose Search name, slug, ID, billing/owner/member email without duplicate customer rows. @aiUsage Staff customer directory; never runs recovery. */
export async function findAssetWorkspaces({ input, context }: {
  input: AssetWorkspaceQueryInput;
  context: BillingReadContext;
}): Promise<BillingQueryPage<AssetWorkspace>> {
  const parsed = input;
  const query = { ...parsed, scope: { kind: "platform" as const } };
  const search = parsed.search;
  const emailMatches = search ? context.db.select({ matched: sql`1` }).from(userTable).where(and(
    containsSearch({ column: userTable.email, search }),
    or(eq(userTable.id, teamTable.personalOwnerId), exists(context.db.select({ matched: sql`1` }).from(teamMembershipTable)
      .where(and(eq(teamMembershipTable.teamId, teamTable.id), eq(teamMembershipTable.userId, userTable.id))))),
  )) : undefined;
  const rows = await context.db.select({ id: teamTable.id, name: teamTable.name, slug: teamTable.slug,
    personalOwnerId: teamTable.personalOwnerId, createdAt: teamTable.createdAt }).from(teamTable).where(and(
    parsed.kind === "personal" ? isNotNull(teamTable.personalOwnerId) : parsed.kind === "shared" ? isNull(teamTable.personalOwnerId) : undefined,
    search ? or(eq(teamTable.id, search), containsSearch({ column: teamTable.name, search }),
      containsSearch({ column: teamTable.slug, search }), containsSearch({ column: teamTable.billingEmail, search }), emailMatches ? exists(emailMatches) : undefined) : undefined,
    queryCursorCondition({ input: query, collection: "asset_workspaces", order: sql<number>`${teamTable.createdAt} * 1000`, id: teamTable.id }),
  )).orderBy(desc(teamTable.createdAt), desc(teamTable.id)).limit(queryLimit(query) + 1);
  return queryPage({ rows: rows.map((row): AssetWorkspace => ({ ...row, createdAt: row.createdAt.getTime(), kind: row.personalOwnerId === null ? "shared" : "personal" })),
    input: query, collection: "asset_workspaces", now: context.now, position: (row) => ({ time: row.createdAt, id: row.id }) });
}

function containsSearch({ column, search }: { column: AnyColumn; search: string }) {
  // D1 restricts LIKE patterns to 50 bytes; literal substring search also preserves % and _ in emails.
  return sql`instr(lower(${column}), lower(${search})) > 0`;
}

/** @aiPurpose Page durable source grants at the selected root or resource scope. @aiUsage Workspace including-resource investigation, never a substitute for effective current assets. */
export async function listAssetGrants({ input, context }: { input: BillingQueryInput; context: BillingReadContext }): Promise<BillingQueryPage<GrantRecord>> {
  const table = billingGrantTable;
  const rows = await context.db.select().from(table).where(and(
    queryScopeCondition({ scope: input.scope, columns: table }),
    queryTimeCondition({ column: table.createdAt, time: queryWindow({ input, now: context.now }) }),
    queryCursorCondition({ input, collection: "asset_grants", order: table.createdAt, id: table.grantId }),
  )).orderBy(desc(table.createdAt), desc(table.grantId)).limit(queryLimit(input) + 1);
  const page = queryPage({ rows, input, collection: "asset_grants", now: context.now, position: (row) => ({ time: row.createdAt, id: row.grantId }) });
  return { ...page, items: page.items.map(grantFromRow) };
}
