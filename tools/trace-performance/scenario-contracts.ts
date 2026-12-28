/** @aiPurpose Shared private recording and sanitized scenario-report contracts for recorder, collector, viewer and Agents. */
import type { AuditStatus, BindingMetrics, TraceAuditContract, TraceAuditReport, TraceSampleReport } from "./contracts.ts";

export const SCENARIO_LIMITS = { requests: 500, interactions: 100, spans: 10_000, fileBytes: 8 * 1024 * 1024, windowMs: 15 * 60_000, events: 5000 } as const;

export interface PrivateBrowserRun {
  version: 1;
  kind: "scenario-browser-private";
  scenarioId: string;
  environment?: string;
  release?: string;
  startedAtMs: number;
  durationMs: number | null;
  status: "completed" | "failed" | "unfinished";
  issues: string[];
  droppedRequests: number;
  limitations?: string[];
  interactions: ScenarioInteraction[];
  requests: PrivateBrowserRequest[];
}

export interface ScenarioInteraction {
  id: string;
  /** Developer-declared static task label; never derive from inputs or DOM text. */
  label: string;
  kind: "navigate" | "click" | "operation";
  startMs: number;
  endMs: number | null;
  status: "completed" | "failed" | "unfinished";
}

export interface PrivateBrowserRequest {
  id: string;
  interactionId: string | null;
  method: string;
  /** Query-free URL pathname, retained privately for exact matching. */
  pathname: string;
  cfRay: string | null;
  category: "document" | "rsc" | "api" | "asset" | "other";
  startMs: number;
  responseMs: number | null;
  endMs: number | null;
  status: "completed" | "failed" | "unfinished";
  statusCode: number | null;
  encodedBytes: number | null;
  decodedBytes: number | null;
  transferBytes: number | null;
  cacheSource: "service-worker" | "browser-cache" | "network" | "unknown";
  edgeCache: "HIT" | "MISS" | "BYPASS" | "DYNAMIC" | "EXPIRED" | "STALE" | "REVALIDATED" | "UPDATING" | "unknown";
}

export interface ScenarioReportPolicy {
  auditContract: TraceAuditContract;
  routes: { pathname: string; label: string; auditScenarioId?: string }[];
  allowedSpanNames: string[];
  allowedOperationIds: string[];
  populationLabels?: Record<string, string>;
}

export interface ScenarioReport {
  version: 1;
  kind: "scenario-performance-report";
  run: { id: string; scenarioId: string; durationMs: number | null; status: PrivateBrowserRun["status"]; capturedAtMs?: number; environment?: string; release?: string };
  policies?: ScenarioBudgetPolicy[];
  coverage: { status: AuditStatus; reasons: string[]; limitations: string[]; headSamplingRate: number; droppedRequests: number };
  interactions: ScenarioInteraction[];
  requests: ScenarioRequest[];
  invocations: ScenarioInvocation[];
  summary: {
    browserRequests: number;
    exactLinks: number;
    ambiguousLinks: number;
    missingLinks: number;
    invocations: number;
    logicalOperations: number | null;
    d1Calls: number | null;
    d1Statements: number | null;
    kvCalls: number | null;
    fetchCalls: number | null;
    r2Calls: number | null;
  };
  /** Same budget engine; all correlation identities were already excluded by TraceAuditReport. */
  audit: TraceAuditReport;
}

export interface ScenarioRequest extends Omit<PrivateBrowserRequest, "pathname" | "cfRay"> {
  routeLabel: string;
  /** Stable invocation aliases only; empty when unavailable or missing. */
  link: {
    status: "exact" | "missing" | "ambiguous" | "unavailable";
    reason: "exact_cf_ray_method_path" | "no_cf_ray" | "no_native_match" | "multiple_native_matches" | "duplicate_browser_match" | "method_path_mismatch" | "cached_response_ray";
    invocationIds: string[];
  };
}

export interface ScenarioInvocation {
  id: string;
  /** Relative only to this invocation; independent requests have independent roots. */
  durationMs: number | null;
  cpuMs: number | null;
  wallMs: number | null;
  handlerResponseMs: number | null;
  streamCompleteMs: number | null;
  executionColos: string[];
  ingressColos: string[];
  coverage: { status: AuditStatus; complete: boolean; reasons: string[] };
  spans: ScenarioSpan[];
  resources: {
    logicalOperations: number;
    d1: TraceSampleReport["d1"];
    kv: BindingMetrics;
    fetchCalls: number;
    r2Calls: number;
    d1RowsRead: number | null;
    d1RowsWritten: number | null;
  } | null;
}

export interface ScenarioSpan {
  id: string;
  parentId: string | null;
  name: string;
  operationId: string | null;
  startMs: number | null;
  durationMs: number | null;
  resource: "d1" | "kv" | "r2" | "fetch" | "operation" | "other";
  metrics: {
    sqlMs: number | null;
    batchStatements: number | null;
    rowsRead: number | null;
    rowsWritten: number | null;
  };
}

export interface ScenarioBudgetPolicy {
  id: string;
  populationLabel: string;
  minimumSamples: number;
  identity: { min: number; max: number };
  d1Budgets: TraceAuditContract["scenarios"][number]["d1Budgets"];
  featureReads: TraceAuditContract["scenarios"][number]["featureReads"];
  requireStreamCompletion: boolean;
}
