/** @aiPurpose Keep scenario drafts, request identity and local graph navigation separate from completed executions. */
import type { DatabaseScenario, DatabaseQueryGraph, DatabaseResultGraph, DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";

import { parseDatabaseScenarioParameters, serializeDatabaseScenarioParameters } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";

export const EXPLORER_MODES = ["structure", "query", "data", "plan"] as const;

/** @aiPurpose Initialize one scenario without reading operational data. @aiUsage Retain the returned session in page memory across scenario switches. */
export function createExplorerSession({ scenario, queryGraph }: { scenario: DatabaseScenario; queryGraph: DatabaseQueryGraph }): ExplorerSession {
  return {
    draft: Object.fromEntries(scenario.parameters.map((parameter) => [parameter.name, parameter.defaultValue ?? ""])),
    submittedParameters: null, execution: null, lastSuccessfulExecution: null, pendingRequestId: null, error: null,
    selectedRow: 0, selection: null, selectedStatementId: null,
    visibleEntityIds: [...new Set(queryGraph.occurrences.map((occurrence) => occurrence.entityId))],
    positions: {}, pinnedIds: [], collapsedIds: [], expandedRecords: false,
  };
}

/** @aiPurpose Apply correlated execution transitions without letting stale responses change the current run. @aiUsage Send every response and failure through this selector using the request ID captured at submit time. */
export function transitionExplorerSession({ session, event }: { session: ExplorerSession; event: ExplorerEvent }): ExplorerSession {
  if (event.type === "draft") {
    return { ...session, draft: { ...session.draft, ...event.values } };
  }
  if (event.type === "start") {
    return { ...session, pendingRequestId: event.requestId, submittedParameters: event.parameters, error: null };
  }
  if (session.pendingRequestId !== event.requestId) {
    return session;
  }
  if (event.type === "failure") {
    return { ...session, pendingRequestId: null, error: event.error };
  }
  if (event.execution.run.requestId !== event.requestId) {
    return { ...session, pendingRequestId: null, error: event.mismatchError };
  }
  return {
    ...session, execution: event.execution, lastSuccessfulExecution: event.execution.run.status === "completed" ? event.execution : session.lastSuccessfulExecution, pendingRequestId: null, error: null,
    selectedRow: 0, selection: null, selectedStatementId: event.execution.diagnostics.statements.find((statement) => statement.purpose === "scenario")?.id ?? null,
    expandedRecords: false,
  };
}

/** @aiPurpose Identify results that belong to the previous parameter snapshot. @aiUsage Compare normalized form values with the execution snapshot, never with a mutable draft reference. */
export function hasChangedParameters({ draft, parameters }: { draft: Record<string, string>; parameters: Record<string, string> }): boolean {
  return [...new Set([...Object.keys(draft), ...Object.keys(parameters)])].some((key) => (draft[key] ?? "") !== (parameters[key] ?? ""));
}

/** @aiPurpose Normalize browser-local dates before validation and snapshot comparison. @aiUsage Use this same result for the request and stale-result indicator; invalid dates return null. */
export function normalizeExplorerParameters({ scenario, draft }: { scenario: DatabaseScenario; draft: Record<string, string> }): Record<string, string> | null {
  const parameters: Record<string, string> = {};
  for (const parameter of scenario.parameters) {
    const value = draft[parameter.name] ?? "";
    if (parameter.type === "datetime" && value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return null;
      }
      parameters[parameter.name] = date.toISOString();
    } else {
      parameters[parameter.name] = value;
    }
  }
  try {
    return serializeDatabaseScenarioParameters(parseDatabaseScenarioParameters({ id: scenario.id, parameters }));
  } catch {
    return null;
  }
}

/** @aiPurpose Focus the already-loaded result graph on one row while preserving a bounded local expansion. @aiUsage This selector never fetches additional records. */
export function selectResultGraph({ graph, row, expanded }: { graph: DatabaseResultGraph; row: number; expanded: boolean }): DatabaseResultGraph & { hiddenCount: number } {
  const candidates = expanded ? graph.nodes : graph.nodes.filter((node) => node.resultRowIndices.includes(row));
  const nodes = candidates.slice(0, DATABASE_EXPLORER_LIMITS.nodes);
  const ids = new Set(nodes.map((node) => node.id));
  const edges = graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)).slice(0, DATABASE_EXPLORER_LIMITS.edges);
  return { ...graph, nodes, edges, hiddenCount: graph.nodes.length - nodes.length, truncated: graph.truncated || candidates.length > nodes.length || graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)).length > edges.length };
}

export type ExplorerMode = typeof EXPLORER_MODES[number];
export type ExplorerSelection =
  | { kind: "entity"; id: string }
  | { kind: "column"; entityId: string; column: string; recordId?: string }
  | { kind: "relation"; id: string; source: "schema" | "query" | "result" }
  | { kind: "record"; id: string }
  | { kind: "statement"; id: string }
  | { kind: "plan-node"; id: string };

export interface GraphPosition { x: number; y: number }
export interface ExplorerSession {
  draft: Record<string, string>;
  submittedParameters: Record<string, string> | null;
  execution: DatabaseScenarioExecution | null;
  lastSuccessfulExecution: DatabaseScenarioExecution | null;
  pendingRequestId: string | null;
  error: string | null;
  selectedRow: number;
  selection: ExplorerSelection | null;
  selectedStatementId: string | null;
  visibleEntityIds: string[];
  positions: Record<string, Record<string, GraphPosition>>;
  pinnedIds: string[];
  collapsedIds: string[];
  expandedRecords: boolean;
}

type ExplorerEvent =
  | { type: "draft"; values: Record<string, string> }
  | { type: "start"; requestId: string; parameters: Record<string, string> }
  | { type: "failure"; requestId: string; error: string }
  | { type: "complete"; requestId: string; execution: DatabaseScenarioExecution; mismatchError: string };
