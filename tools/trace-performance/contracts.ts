/** @aiPurpose Native contracts for bounded invocation-level performance evidence and scenario policy. */

export interface TraceAuditContract {
  version: 1;
  scenarios: TraceScenario[];
}

export interface TraceScenario {
  id: string;
  /** Collector-established identity, role and data state; no inference from private attributes. */
  population: string;
  match: { method: string; pathname: string; operationId?: string };
  minimumSamples: number;
  identity: { min: number; max: number };
  d1Budgets: { scope: SpanSelector | "invocation"; maxCalls: number }[];
  featureReads: { selector: SpanSelector; min: number; max: number }[];
  requireStreamCompletion: boolean;
}

export interface SpanSelector {
  spanName?: string;
  operationId?: string;
}

export interface TraceCapture {
  version: 1;
  collection: {
    queryStatus: "COMPLETED" | "STARTED" | "unknown";
    truncated: boolean;
    headSamplingRate: number;
    /** The bounded export limit; reaching it invalidates coverage. */
    eventLimit: number;
  };
  samples: TraceSample[];
  /** Native result or API envelope; the adapter also accepts its sanitized canonical output. */
  telemetry: unknown;
}

export interface TraceSample {
  traceId: string;
  requestId: string;
  scenarioId: string;
  /** True only after collecting the complete invocation, including deferred work. */
  complete: boolean;
  expectedSpanCount: number;
  /** Independently observed end of response body, relative to invocation start. */
  streamCompleteMs?: number;
}

export interface NativeTelemetry {
  format: "trace-performance-native-v1";
  queryStatus: string | null;
  truncated: boolean;
  eventCount: number;
  reportedCount: number | null;
  issues: string[];
  spans: NativeSpan[];
  invocations: NativeInvocation[];
}

export interface NativeSpan {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  requestId: string | null;
  name: string;
  startMs: number | null;
  endMs: number | null;
  attributes: Record<string, string | number | boolean>;
}

export interface NativeInvocation {
  traceId: string;
  requestId: string;
  method: string | null;
  pathname: string | null;
  cpuMs: number | null;
  wallMs: number | null;
  ingressColo: string | null;
  /** Exact normalized response/request Ray correlation; not metadata.requestId. */
  rayId?: string | null;
  truncated: boolean;
}

export interface BindingMetrics {
  calls: number;
  /** Sums may overlap and include background work; none is a critical-path estimate. */
  bindingSumMs: number | null;
  activeUnionMs: number | null;
  overlapMs: number | null;
  afterHandlerUnionMs: number | null;
}

export interface TraceSampleReport {
  sample: number;
  scenarioId: string;
  status: AuditStatus;
  issues: string[];
  violations: string[];
  identityValidations: number;
  featureReads: number[];
  d1BudgetCalls: number[];
  d1: BindingMetrics & { sqlSumMs: number | null; statements: number | null; serviceColos: string[] };
  kv: BindingMetrics;
  cpuMs: number | null;
  wallMs: number | null;
  handlerResponseMs: number | null;
  streamCompleteMs: number | null;
  runtimeSpanMs: number | null;
  executionColos: string[];
  ingressColos: string[];
}

export type AuditStatus = "pass" | "violation" | "insufficient";

export interface TraceAuditReport {
  version: 1;
  status: AuditStatus;
  issues: string[];
  headSamplingRate: number;
  duplicateSpans: number;
  duplicateSamples: number;
  scenarios: { id: string; status: AuditStatus; observed: number; complete: number; required: number }[];
  samples: TraceSampleReport[];
}
