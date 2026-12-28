/** @aiPurpose Preserve results and D1 metadata from one explicitly supplied session read. */
import "server-only";

import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseCell } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseStatementExecution } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { decodeRepositoryRow } from "./select";

import type { DatabaseExecutionClock, DatabaseObservation } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
export type { DatabaseObservation } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";

/** @aiUsage The query must explicitly alias every projected column with its matching decoder key. */
interface ObservableDatabaseSelect {
  query: { toSQL(): { sql: string; params: unknown[] } };
  columns: Record<string, SQLiteColumn>;
}

/** @aiUsage Execute exactly once and decode by explicit names, including null/date/JSON/boolean values. */
export async function readObservedSelect({ database, select, observation, clock, source, occurrenceIds, queryStepId }: {
  database: Pick<D1DatabaseSession, "prepare">;
  select: ObservableDatabaseSelect;
  clock: DatabaseExecutionClock;
  observation?: DatabaseObservation;
  source: string;
  occurrenceIds: string[];
  queryStepId: string;
}): Promise<{ rows: Record<string, DatabaseCell>[]; sql: string; parameters: DatabaseCell[] }> {
  const compiled = select.query.toSQL();
  const parameters = compiled.params.map(databaseCell);
  const result = await executeObservedStatement({ database, sql: compiled.sql, parameters, observation, clock,
    source, occurrenceIds, queryStepId, purpose: "scenario" });
  const rows = result.results.map((row) => Object.fromEntries(Object.entries(decodeRepositoryRow({ columns: select.columns, row }))
    .map(([key, value]) => [key, databaseCell(value)])));
  return { rows, sql: compiled.sql, parameters };
}

/** @aiUsage Diagnostic calls use a separate purpose and never repeat the target SELECT. */
export async function executeObservedStatement({ database, sql, parameters, observation, clock, source, occurrenceIds, queryStepId, purpose }: {
  database: Pick<D1DatabaseSession, "prepare">;
  sql: string;
  clock: DatabaseExecutionClock;
  parameters: DatabaseCell[];
  observation?: DatabaseObservation;
  source: string;
  occurrenceIds: string[];
  queryStepId: string;
  purpose: DatabaseStatementExecution["purpose"];
}): Promise<D1Result<Record<string, unknown>>> {
  const startedAt = clock.monotonic();
  let result: D1Result<Record<string, unknown>> | undefined;
  try {
    result = await database.prepare(sql).bind(...parameters).all<Record<string, unknown>>();
    return result;
  } finally {
    if (observation) {
      recordStatementObservation({ observation, result, startedAt, clock, queryStepId, purpose, source, sql, parameters, occurrenceIds });
    }
  }
}

function recordStatementObservation({ observation, result, startedAt, clock, queryStepId, purpose, source, sql, parameters, occurrenceIds }: {
  observation: DatabaseObservation;
  result: D1Result<Record<string, unknown>> | undefined;
  startedAt: number;
  clock: DatabaseExecutionClock;
  queryStepId: string;
  purpose: DatabaseStatementExecution["purpose"];
  source: string;
  sql: string;
  parameters: DatabaseCell[];
  occurrenceIds: string[];
}) {
  if (observation.statements.length >= DATABASE_EXPLORER_LIMITS.statements) {
    observation.exceededBudget = true;
    if (purpose === "scenario") {
      observation.targetBudgetExceeded = true;
    }
    return;
  }
  const meta = result?.meta;
  const timingsDuration = metric(meta?.timings?.sql_duration_ms);
  const duration = timingsDuration ?? metric(meta?.duration);
  observation.statements.push({ id: `statement-${observation.statements.length + 1}`, queryStepId, purpose,
    source, sql, parameters, occurrenceIds, startedOffsetMs: startedAt - observation.startedAt,
    bindingWallMs: clock.monotonic() - startedAt, sqlDurationMs: duration,
    sqlDurationSource: timingsDuration !== null ? "timings" : duration !== null ? "duration" : "unavailable",
    rowsRead: metric(meta?.rows_read), rowsWritten: metric(meta?.rows_written),
    returnedSqlRows: result ? result.results.length : null, attempts: metric(meta?.total_attempts),
    counterScope: meta ? "last_engine_attempt" : "unavailable" });
}

/** @aiUsage Convert decoded storage values to the existing scalar table transport. */
function databaseCell(value: unknown): DatabaseCell {
  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  throw new Error("Unsupported database query value.");
}

function metric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
