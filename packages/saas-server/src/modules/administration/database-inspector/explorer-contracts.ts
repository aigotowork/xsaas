/** @aiPurpose Shared serializable contracts for schema, query, result and execution exploration. */
import type { DatabaseCell, DatabaseColumnDescription, DatabaseScenarioResult, DatabaseTableDescription } from "./contracts";

interface DatabaseGraphColumn extends DatabaseColumnDescription {
  formatId?: string;
}

export interface DatabaseSchemaEntity extends DatabaseTableDescription {
  id: string;
  columns: DatabaseGraphColumn[];
  keys: { name: string; kind: "primary" | "unique"; columns: string[]; conditional: boolean }[];
}

export interface DatabaseCardinality {
  min: 0 | 1 | "unknown";
  max: 1 | "many" | "unknown";
}

export interface DatabaseSchemaRelation {
  id: string;
  role: string;
  fromEntityId: string;
  fromColumns: string[];
  toEntityId: string;
  toColumns: string[];
  toPerFrom: DatabaseCardinality;
  fromPerTo: DatabaseCardinality;
  evidence: ("foreign-key" | "orm" | "dictionary")[];
}

export interface DatabaseSchemaGraph {
  entities: DatabaseSchemaEntity[];
  relations: DatabaseSchemaRelation[];
}

interface DatabaseQueryOccurrence {
  id: string;
  entityId: string;
  alias: string;
  role: string;
  identityColumns?: string[];
}

export interface DatabaseQueryGraph {
  rootOccurrenceId: string | null;
  occurrences: DatabaseQueryOccurrence[];
  joins: {
    id: string;
    fromOccurrenceId: string;
    toOccurrenceId: string;
    type: "inner" | "left" | "logical";
    fieldPairs: { from: string; to: string }[];
    schemaRelationId: string | null;
  }[];
  outputs: {
    key: string;
    kind: "column" | "computed";
    sources: { occurrenceId: string; column: string }[];
  }[];
  conditions?: { sql: string; sources: { occurrenceId: string; column: string }[] }[];
  ordering?: { sql: string; sources: { occurrenceId: string; column: string }[] }[];
  coverage: "complete" | "partial";
}

export interface DatabaseResultNode {
  id: string;
  kind: "entity" | "computed" | "result";
  entityId: string | null;
  occurrenceId: string | null;
  identity: { columns: string[]; values: DatabaseCell[] } | null;
  label: string;
  cells: Record<string, DatabaseCell>;
  resultRowIndices: number[];
}

export interface DatabaseResultGraph {
  nodes: DatabaseResultNode[];
  edges: { id: string; from: string; to: string; role: string; schemaRelationId: string | null }[];
  coverage: "complete" | "partial" | "unavailable";
  truncated: boolean;
}

export interface DatabaseStatementExecution {
  id: string;
  queryStepId: string;
  purpose: "scenario" | "diagnostic";
  source: string;
  sql: string;
  parameters: DatabaseCell[];
  occurrenceIds: string[];
  startedOffsetMs: number;
  bindingWallMs: number;
  sqlDurationMs: number | null;
  sqlDurationSource: "timings" | "duration" | "unavailable";
  rowsRead: number | null;
  rowsWritten: number | null;
  returnedSqlRows: number | null;
  attempts: number | null;
  counterScope: "last_engine_attempt" | "unavailable";
}

export interface DatabaseQueryPlanNode {
  id: string;
  parentId: string | null;
  statementId: string;
  kind: "scan" | "search" | "temp_btree" | "subquery" | "other";
  occurrenceId: string | null;
  mapping: "matched" | "ambiguous" | "unmapped";
  indexName: string | null;
  covering: boolean | null;
  detail: string;
}

export interface DatabaseQueryPlan {
  statementId: string;
  state: "complete" | "partial" | "failed" | "unavailable";
  collectedAt: string;
  nodes: DatabaseQueryPlanNode[];
  raw: { id: number; parent: number; notused: number; detail: string }[];
  reason: string | null;
}

export interface DatabaseExecutionDiagnostics {
  statements: DatabaseStatementExecution[];
  plans: DatabaseQueryPlan[];
  metricsCoverage: "complete" | "partial" | "unavailable";
  planCoverage: "not_requested" | "complete" | "partial" | "unavailable";
  reasons: string[];
  summary: {
    observedStatementCount: number;
    rowsRead: number | null;
    rowsWritten: number | null;
    sqlDurationMs: number | null;
    returnedSqlRows: number | null;
    diagnosticRowsRead: number | null;
    diagnosticWallMs: number;
  };
}

export interface DatabaseScenarioExecution {
  run: {
    id: string;
    requestId: string;
    scenarioId: string;
    parameters: Record<string, string>;
    startedAt: string;
    completedAt: string;
    scenarioWallMs: number;
    status: "completed" | "failed";
    failureCode: "QUERY_FAILED" | null;
    source: string;
  };
  result: DatabaseScenarioResult | null;
  queryGraph: DatabaseQueryGraph;
  graph: DatabaseResultGraph;
  diagnostics: DatabaseExecutionDiagnostics;
}
