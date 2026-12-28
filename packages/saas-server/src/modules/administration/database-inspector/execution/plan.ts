/** @aiPurpose Interpret captured SQLite plans without acquiring storage. */
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseQueryGraph, DatabaseQueryPlan, DatabaseQueryPlanNode, DatabaseStatementExecution } from "../explorer-contracts";

/** @aiUsage Retain raw rows; unsupported or ambiguous plan text never highlights a guessed entity. */
export function parseDatabaseQueryPlan({ statement, queryGraph, rows, collectedAt, limit = DATABASE_EXPLORER_LIMITS.planNodes }: {
  statement: DatabaseStatementExecution;
  queryGraph: DatabaseQueryGraph;
  rows: Record<string, unknown>[];
  collectedAt: string;
  limit?: number;
}): DatabaseQueryPlan {
  const raw: DatabaseQueryPlan["raw"] = [];
  let partial = rows.length > limit;
  for (const row of rows.slice(0, limit)) {
    if (typeof row.id === "number" && typeof row.parent === "number" && typeof row.notused === "number" && typeof row.detail === "string") {
      raw.push({ id: row.id, parent: row.parent, notused: row.notused, detail: row.detail });
    } else {
      partial = true;
    }
  }
  const ids = new Set(raw.map((row) => row.id));
  const nodes = raw.map((row): DatabaseQueryPlanNode => {
    const parsed = describePlanNode({ row, ids, statement, queryGraph });
    if (parsed.partial) {
      partial = true;
    }
    return parsed.node;
  });
  return { statementId: statement.id, collectedAt, state: partial ? "partial" : "complete", nodes, raw,
    reason: partial ? rows.length > limit ? "OBSERVATION_BUDGET_EXCEEDED" : "PLAN_MAPPING_PARTIAL" : null };
}

function describePlanNode({ row, ids, statement, queryGraph }: {
  row: DatabaseQueryPlan["raw"][number]; ids: Set<number>; statement: DatabaseStatementExecution; queryGraph: DatabaseQueryGraph;
}): { node: DatabaseQueryPlanNode; partial: boolean } {
  const access = /^(SCAN|SEARCH)\s+(?:TABLE\s+)?["`\[]?([^\s"`\]()]+)/i.exec(row.detail);
  const kind = planNodeKind({ access, detail: row.detail });
  const candidates = planOccurrenceCandidates({ alias: access?.[2], statement, queryGraph });
  const mapping = candidates.length === 1 ? "matched" : candidates.length > 1 ? "ambiguous" : "unmapped";
  const index = /\bUSING\s+(?:COVERING\s+)?INDEX\s+["`\[]?([^\s"`\]()]+)/i.exec(row.detail);
  return { partial: kind === "other" || Boolean(access && mapping !== "matched"),
    node: { id: `${statement.id}:plan:${row.id}`, parentId: ids.has(row.parent) && row.parent !== row.id ? `${statement.id}:plan:${row.parent}` : null,
      statementId: statement.id, kind, occurrenceId: mapping === "matched" ? candidates[0].id : null,
      mapping, indexName: index?.[1] ?? null, covering: access ? /\bCOVERING\s+INDEX\b/i.test(row.detail) : null, detail: row.detail } };
}

function planNodeKind({ access, detail }: { access: RegExpExecArray | null; detail: string }): DatabaseQueryPlanNode["kind"] {
  if (access) {
    return access[1].toUpperCase() === "SCAN" ? "scan" : "search";
  }
  if (/USE TEMP B-TREE/i.test(detail)) {
    return "temp_btree";
  }
  return /SUBQUERY|CO-ROUTINE|MATERIALIZE/i.test(detail) ? "subquery" : "other";
}

function planOccurrenceCandidates({ alias, statement, queryGraph }: {
  alias: string | undefined; statement: DatabaseStatementExecution; queryGraph: DatabaseQueryGraph;
}) {
  const eligible = queryGraph.occurrences.filter((occurrence) => statement.occurrenceIds.includes(occurrence.id));
  const exact = eligible.filter((occurrence) => occurrence.alias === alias);
  return exact.length > 0 ? exact : eligible.filter((occurrence) => occurrence.entityId === alias);
}
