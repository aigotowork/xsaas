/** @aiPurpose Describe computed reads without copying domain rules or inventing complete SQL lineage. */
import "server-only";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingBalancesInput, billingFulfillmentsInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/billing.ts";
import { featureChangesInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/features.ts";
import type { DatabaseQueryInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import { DATABASE_SCENARIO_MAX_ROWS } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import { FEATURE_OVERRIDE_HISTORY_LIMIT } from "@xsaas/app/config/features/contracts.ts";
import type { BalanceSummary } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { DatabaseDomainReads } from "./ports";
import type { DatabaseCell, DatabaseInspectionQuery, DatabaseScenarioResult } from "./contracts";

type Fulfillment = Awaited<ReturnType<import("./ports").BillingScenarioReader["listFulfillments"]>>["items"][number];
type FeatureChange = Awaited<ReturnType<typeof import("@xsaas/app/config/features/store.ts").listFeatureOverrideHistory>>[number];

const balanceColumns = {
  kind: (row: BalanceSummary) => row.kind, definitionId: (row: BalanceSummary) => row.definition.id,
  revision: (row: BalanceSummary) => row.definition.revision, unit: (row: BalanceSummary) => row.unit,
  available: (row: BalanceSummary) => row.available, held: (row: BalanceSummary) => row.held, consumed: (row: BalanceSummary) => row.consumed,
  periodStart: (row: BalanceSummary) => iso(row.period?.start), periodEnd: (row: BalanceSummary) => iso(row.period?.end), nextExpiry: (row: BalanceSummary) => iso(row.nextExpiry),
};
const fulfillmentColumns = {
  id: (row: Fulfillment) => row.id, workspaceId: (row: Fulfillment) => row.workspaceId,
  resourceKind: (row: Fulfillment) => row.effect.target.resource?.kind ?? null, resourceId: (row: Fulfillment) => row.effect.target.resource?.id ?? null,
  sourceId: (row: Fulfillment) => row.sourceId, status: (row: Fulfillment) => row.status, code: (row: Fulfillment) => row.code,
  packageId: (row: Fulfillment) => row.effect.packageRef.id, packageRevision: (row: Fulfillment) => row.effect.packageRef.revision,
  effectId: (row: Fulfillment) => row.effect.effect.id, startsAt: (row: Fulfillment) => iso(row.effect.startsAt), expiresAt: (row: Fulfillment) => iso(row.effect.expiresAt),
  grantId: (row: Fulfillment) => row.grantId, reason: (row: Fulfillment) => row.effect.reason,
};
const featureColumns = {
  key: (row: FeatureChange) => row.key, revision: (row: FeatureChange) => row.revision,
  previousValue: (row: FeatureChange) => row.previousValue, value: (row: FeatureChange) => row.value,
  reason: (row: FeatureChange) => row.reason, actorId: (row: FeatureChange) => row.actorId, changedAt: (row: FeatureChange) => row.changedAt,
};

/** @aiPurpose Use one computed projection for result rows and column discovery. @aiUsage Authoritative balance computation remains in Billing. */
export function projectDatabaseBalances(rows: BalanceSummary[]) {
  return { truncated: rows.length > DATABASE_SCENARIO_MAX_ROWS, rows: project({ rows: rows.slice(0, DATABASE_SCENARIO_MAX_ROWS), columns: balanceColumns }) };
}

/** @aiPurpose Preserve the native fulfillment page and one declared projection. @aiUsage Listing never retries or grants effects. */
export function projectDatabaseFulfillments(page: Awaited<ReturnType<import("./ports").BillingScenarioReader["listFulfillments"]>>) {
  return { truncated: page.nextCursor !== null, rows: project({ rows: page.items, columns: fulfillmentColumns }) };
}

/** @aiPurpose Retain the global feature-history window before applying its optional key filter. @aiUsage Null values keep their inheritance meaning. */
export function projectDatabaseFeatureChanges({ rows, key }: { rows: FeatureChange[]; key?: string }) {
  return { truncated: rows.length === FEATURE_OVERRIDE_HISTORY_LIMIT, rows: project({ rows: rows.filter((row) => key === undefined || row.key === key), columns: featureColumns }) };
}

/** @aiPurpose Bind the independently computed scenarios to their existing readers. @aiUsage Stored Repo queries are collected separately; these projections remain explicitly partial. */
export function createComputedDatabaseQueries({ domains }: { domains: DatabaseDomainReads }): DatabaseInspectionQuery[] {
  return [
    computed({ input: billingBalancesInput, columns: Object.keys(balanceColumns), tables: ["billing_bucket", "billing_grant"],
      source: "packages/saas-server/src/modules/billing/ledger/history.ts#getBalanceSummary", read: domains.balances }),
    computed({ input: billingFulfillmentsInput, columns: Object.keys(fulfillmentColumns), tables: ["billing_fulfillment"],
      source: "packages/saas-server/src/modules/billing/fulfillment/service.ts#listFulfillments", read: domains.fulfillments }),
    computed({ input: featureChangesInput, columns: Object.keys(featureColumns), tables: ["feature_override_change"],
      source: "@xsaas/app/config/features/store.ts#listFeatureOverrideHistory", read: domains.featureChanges }),
  ];
}

function computed<TSchema extends z.ZodObject>({ input, columns, tables, source, read }: {
  input: DatabaseQueryInput<TSchema>; columns: string[]; tables: string[]; source: string;
  read(input: z.output<TSchema>): Promise<Pick<DatabaseScenarioResult, "rows" | "queries" | "truncated">>;
}): DatabaseInspectionQuery {
  return { id: input.id, source, columns, instrumented: false,
    describe: () => ({ rootOccurrenceId: tables[0] ?? null,
      occurrences: tables.map((entityId) => ({ id: entityId, entityId, alias: entityId, role: "service-source" })), joins: [],
      outputs: columns.map((key) => ({ key, kind: "computed", sources: [] })), coverage: "partial" }),
    read: ({ parameters }) => read(input.parameters.parse(parameters)),
  };
}

function project<T>({ rows, columns }: { rows: T[]; columns: Record<string, (row: T) => DatabaseCell> }): Record<string, DatabaseCell>[] {
  return rows.map((row) => Object.fromEntries(Object.entries(columns).map(([key, select]) => [key, select(row)])));
}

function iso(timestamp: number | null | undefined): string | null {
  return timestamp === null || timestamp === undefined ? null : new Date(timestamp).toISOString();
}
