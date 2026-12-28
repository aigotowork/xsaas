/** @aiPurpose Evaluate finite performance scenarios against complete native invocation evidence. */
import type {
  AuditStatus, BindingMetrics, NativeInvocation, NativeSpan, NativeTelemetry, SpanSelector, TraceAuditContract,
  TraceAuditReport, TraceCapture, TraceSample, TraceSampleReport, TraceScenario,
} from "./contracts.ts";
import { adaptNativeTelemetry } from "./telemetry.ts";
import { descendsFrom, spanDuration, spanMetric, spanResource } from "./span-tree.ts";

const IDENTITY_SPAN = "app.auth.session.validate";
const IDENTIFIER = /^[a-z][a-z0-9_-]{0,63}$/;
const MAX_SCENARIOS = 64;
const MAX_SAMPLES = 1000;

/**
 * @aiPurpose Return sanitized acceptance and numeric observations; unknown coverage cannot pass.
 * @aiUsage Supply a scenario contract and native capture; the function performs no I/O or credential access.
 */
export function auditTracePerformance({ contract, capture }: { contract: unknown; capture: unknown }): TraceAuditReport {
  assertContract(contract);
  assertCapture(capture);
  const native = adaptNativeTelemetry(capture.telemetry);
  const issues = [...native.issues];
  if (capture.collection.queryStatus !== "COMPLETED" || (native.queryStatus !== null && native.queryStatus !== "COMPLETED")) {
    issues.push("query_not_completed");
  }
  if (capture.collection.truncated || native.truncated || native.eventCount >= capture.collection.eventLimit ||
    (native.reportedCount !== null && native.reportedCount > native.eventCount)) {
    issues.push("export_truncated_or_at_limit");
  }
  const index = indexNativeSpans(native.spans);
  const { samples, duplicateSamples } = evaluateCaptureSamples({ contract, capture, native, index, issues });
  for (const sample of samples) {
    sample.issues = [...new Set([...sample.issues, ...issues])];
    sample.status = status({ issues: sample.issues, violations: sample.violations });
  }
  const scenarios = contract.scenarios.map((scenario) => {
    const selected = samples.filter((sample) => sample.scenarioId === scenario.id);
    const complete = selected.filter((sample) => sample.issues.length === 0).length;
    const violations = selected.flatMap((sample) => sample.violations);
    const coverageIssues = complete < scenario.minimumSamples || selected.some((sample) => sample.issues.length) || issues.length > 0;
    return { id: scenario.id, status: status({ issues: coverageIssues ? ["coverage"] : [], violations }),
      observed: selected.length, complete, required: scenario.minimumSamples };
  });
  if (scenarios.some((scenario) => scenario.complete < scenario.required)) {
    issues.push("minimum_complete_samples_not_met");
  }
  if (samples.some((sample) => sample.issues.length > 0)) {
    issues.push("sample_evidence_incomplete");
  }
  return {
    version: 1,
    status: status({ issues, violations: samples.flatMap((sample) => sample.violations) }),
    issues: [...new Set(issues)], headSamplingRate: capture.collection.headSamplingRate,
    duplicateSpans: index.duplicateSpans, duplicateSamples, scenarios, samples,
  };
}

/** @aiPurpose Validate the existing native capture contract for scenario consumers. @aiUsage This adds no completeness assertions or telemetry reads. */
export function parseTraceCapture(input: unknown): TraceCapture {
  assertCapture(input);
  return input;
}

/** @aiPurpose Inspect native invocation observations with the same measurement code as acceptance. @aiUsage Private report adapter only; this never attests completeness or selects a scenario budget. */
export function inspectTraceInvocation({ native, traceId, requestId, streamCompleteMs }: {
  native: NativeTelemetry; traceId: string; requestId: string; streamCompleteMs?: number;
}) {
  const trace = new Map<string, NativeSpan>();
  for (const span of native.spans.filter((entry) => entry.traceId === traceId)) {
    if (!trace.has(span.spanId)) {
      trace.set(span.spanId, span);
    }
  }
  const sample: TraceSample = { traceId, requestId, scenarioId: "inspection", complete: false, expectedSpanCount: trace.size, streamCompleteMs };
  const issues: string[] = [];
  const evidence = collectInvocationEvidence({ sample, trace,
    invocations: native.invocations.filter((entry) => entry.traceId === traceId && entry.requestId === requestId), issues });
  const observations = measureInvocation({ sample, requireStreamCompletion: false, evidence, issues });
  return { root: evidence.root, spans: evidence.owned, issues,
    ...observations,
    d1: measureD1({ spans: evidence.owned.filter((span) => spanResource(span) === "d1"), handlerEnd: evidence.request?.endMs ?? null, issues }),
    kv: bindingMetrics({ spans: evidence.owned.filter((span) => spanResource(span) === "kv"), handlerEnd: evidence.request?.endMs ?? null }),
  };
}

function indexNativeSpans(spans: NativeSpan[]) {
  const spansByTrace = new Map<string, Map<string, NativeSpan>>();
  const conflictingTraces = new Set<string>();
  let duplicateSpans = 0;
  for (const span of spans) {
    let trace = spansByTrace.get(span.traceId);
    if (!trace) {
      trace = new Map();
      spansByTrace.set(span.traceId, trace);
    }
    const previous = trace.get(span.spanId);
    if (previous) {
      duplicateSpans++;
      if (JSON.stringify(previous) !== JSON.stringify(span)) {
        conflictingTraces.add(span.traceId);
      }
    } else {
      trace.set(span.spanId, span);
    }
  }
  return { spansByTrace, conflictingTraces, duplicateSpans };
}

function evaluateCaptureSamples({ contract, capture, native, index, issues }: {
  contract: TraceAuditContract; capture: TraceCapture; native: NativeTelemetry;
  index: ReturnType<typeof indexNativeSpans>; issues: string[];
}) {
  const { spansByTrace, conflictingTraces } = index;
  const samples: TraceSampleReport[] = [];
  const seen = new Map<string, TraceSample>();
  let duplicateSamples = 0;
  for (const sample of capture.samples) {
    const key = JSON.stringify([sample.traceId, sample.requestId]);
    const previous = seen.get(key);
    if (previous) {
      duplicateSamples++;
      if (JSON.stringify(previous) !== JSON.stringify(sample)) {
        issues.push("conflicting_sample_assignment");
      }
      continue;
    }
    seen.set(key, sample);
    const scenario = contract.scenarios.find((entry) => entry.id === sample.scenarioId);
    if (!scenario) {
      issues.push("unknown_scenario_assignment");
      continue;
    }
    const trace = spansByTrace.get(sample.traceId) ?? new Map<string, NativeSpan>();
    const invocations = native.invocations.filter((entry) => entry.traceId === sample.traceId && entry.requestId === sample.requestId);
    const report = evaluateSample({ sample, scenario, trace, invocations, ordinal: samples.length + 1 });
    if (conflictingTraces.has(sample.traceId)) {
      report.issues.push("conflicting_span_identity");
    }
    report.status = status({ issues: report.issues, violations: report.violations });
    samples.push(report);
  }
  return { samples, duplicateSamples };
}

function evaluateSample({ sample, scenario, trace, invocations, ordinal }: {
  sample: TraceSample; scenario: TraceScenario; trace: Map<string, NativeSpan>;
  invocations: NativeInvocation[]; ordinal: number;
}): TraceSampleReport {
  const issues: string[] = [];
  const violations: string[] = [];
  const evidence = collectInvocationEvidence({ sample, trace, invocations, issues });
  const { root, owned, request } = evidence;
  matchScenario({ scenario, evidence, issues });
  const identityValidations = owned.filter((span) => span.name === IDENTITY_SPAN).length;
  checkCount({ value: identityValidations, min: scenario.identity.min, max: scenario.identity.max, code: "identity_validation", issues, violations });
  const featureReads = scenario.featureReads.map((rule, index) => {
    const count = owned.filter((span) => matches({ span, selector: rule.selector })).length;
    checkCount({ value: count, min: rule.min, max: rule.max, code: `feature_read_${index + 1}`, issues, violations });
    return count;
  });
  const d1Spans = owned.filter((span) => spanResource(span) === "d1");
  const kvSpans = owned.filter((span) => spanResource(span) === "kv");
  const d1BudgetCalls = scenario.d1Budgets.map((budget, index) => {
    const selector = budget.scope;
    const scopes = selector === "invocation" ? [root].filter((span): span is NativeSpan => span !== undefined) : owned.filter((span) => matches({ span, selector }));
    if (scopes.length === 0) {
      issues.push(`d1_scope_${index + 1}_missing`);
    }
    const count = d1Spans.filter((span) => scopes.some((scope) => descendsFrom({ span, ancestor: scope.spanId, trace }))).length;
    if (count > budget.maxCalls) {
      violations.push(`d1_budget_${index + 1}_exceeded`);
    }
    return count;
  });
  const observations = measureInvocation({ sample, requireStreamCompletion: scenario.requireStreamCompletion, evidence, issues });
  const d1 = measureD1({ spans: d1Spans, handlerEnd: request?.endMs ?? null, issues });
  return {
    sample: ordinal, scenarioId: scenario.id, status: "insufficient", issues: [...new Set(issues)], violations,
    identityValidations, featureReads, d1BudgetCalls, d1,
    kv: bindingMetrics({ spans: kvSpans, handlerEnd: request?.endMs ?? null }),
    ...observations,
  };
}

function collectInvocationEvidence({ sample, trace, invocations, issues }: {
  sample: TraceSample; trace: Map<string, NativeSpan>; invocations: NativeInvocation[]; issues: string[];
}): InvocationEvidence {
  const roots = [...trace.values()].filter((span) => span.requestId === sample.requestId && !span.parentSpanId);
  if (roots.length !== 1) {
    issues.push("invocation_root_missing_or_ambiguous");
  }
  const root = roots[0];
  const owned = [...trace.values()].filter((span) => root && descendsFrom({ span, ancestor: root.spanId, trace }));
  if (!sample.complete || sample.expectedSpanCount !== owned.length) {
    issues.push("invocation_partial_or_span_count_mismatch");
  }
  // An orphan with no requestId cannot safely be assigned to another invocation in this trace.
  if ([...trace.values()].some((span) => span.parentSpanId && !trace.has(span.parentSpanId))) {
    issues.push("orphan_span");
  }
  const traceRoots = [...trace.values()].filter((span) => !span.parentSpanId && span.requestId);
  if ([...trace.values()].some((span) => !traceRoots.some((ancestor) => descendsFrom({ span, ancestor: ancestor.spanId, trace })))) {
    issues.push("trace_has_disconnected_spans");
  }
  const invocation = mergeInvocations({ invocations, issues });
  if (invocation?.truncated) {
    issues.push("invocation_truncated");
  }
  const requests = owned.filter((span) => span.name === "app.request");
  if (requests.length !== 1) {
    issues.push("handler_span_missing_or_ambiguous");
  }
  const request = requests[0];
  if (owned.some((span) => spanDuration(span) === null)) {
    issues.push("span_timing_missing");
  }
  if (root && owned.some((span) => span.startMs !== null && root.startMs !== null && span.startMs < root.startMs)) {
    issues.push("span_precedes_invocation");
  }
  return { root, owned, request, invocation };
}

function matchScenario({ scenario, evidence, issues }: {
  scenario: TraceScenario; evidence: InvocationEvidence; issues: string[];
}): void {
  const { invocation, request, owned } = evidence;
  const method = invocation?.method ?? stringAttribute({ span: request, key: "http.request.method" });
  const pathname = invocation?.pathname ?? stringAttribute({ span: request, key: "url.path" });
  const handlerMethod = stringAttribute({ span: request, key: "http.request.method" });
  const handlerPath = stringAttribute({ span: request, key: "url.path" });
  if ((handlerMethod && handlerMethod !== method) || (handlerPath && handlerPath !== pathname)) {
    issues.push("conflicting_request_match_metadata");
  }
  if (method !== scenario.match.method || pathname !== scenario.match.pathname ||
    (scenario.match.operationId && !owned.some((span) => matches({ span, selector: { operationId: scenario.match.operationId } })))) {
    issues.push("scenario_match_unproven");
  }
}

function measureInvocation({ sample, requireStreamCompletion, evidence, issues }: {
  sample: TraceSample; requireStreamCompletion: boolean; evidence: InvocationEvidence; issues: string[];
}) {
  const { root, owned, request, invocation } = evidence;
  const executionColos = codes(owned.map((span) => stringAttribute({ span, key: "cloudflare.colo" })));
  if (executionColos.length === 0) {
    issues.push("execution_colo_missing");
  }
  const cpuMs = invocation?.cpuMs ?? spanMetric({ span: root, key: "cpu_time_ms" });
  const wallMs = invocation?.wallMs ?? spanMetric({ span: root, key: "wall_time_ms" });
  if (cpuMs === null || wallMs === null) {
    issues.push("invocation_cpu_or_wall_missing");
  }
  const streamCompleteMs = measureStreamCompletion({ sample, requireStreamCompletion, root, request, wallMs, issues });
  return {
    cpuMs, wallMs, handlerResponseMs: request ? spanDuration(request) : null,
    runtimeSpanMs: root ? spanDuration(root) : null, streamCompleteMs,
    executionColos, ingressColos: codes([invocation?.ingressColo ?? null]),
  };
}

function measureStreamCompletion({ sample, requireStreamCompletion, root, request, wallMs, issues }: {
  sample: TraceSample; requireStreamCompletion: boolean; root: NativeSpan | undefined; request: NativeSpan | undefined;
  wallMs: number | null; issues: string[];
}): number | null {
  const streamCompleteMs = sample.streamCompleteMs ?? null;
  const invocationStart = root?.startMs ?? null;
  const responseEnd = request?.endMs ?? null;
  const responseEndMs = invocationStart !== null && responseEnd !== null ? responseEnd - invocationStart : null;
  if ((requireStreamCompletion && streamCompleteMs === null) ||
    (streamCompleteMs !== null && (responseEndMs === null || streamCompleteMs < responseEndMs || (wallMs !== null && streamCompleteMs > wallMs)))) {
    issues.push("stream_completion_missing_or_inconsistent");
  }
  return streamCompleteMs;
}

function measureD1({ spans: d1Spans, handlerEnd, issues }: {
  spans: NativeSpan[]; handlerEnd: number | null; issues: string[];
}): TraceSampleReport["d1"] {
  const sqlDurations = d1Spans.map((span) => spanMetric({ span, key: "cloudflare.d1.response.sql_duration_ms" }));
  if (sqlDurations.includes(null)) {
    issues.push("d1_sql_timing_missing");
  }
  const serviceColos = codes(d1Spans.map((span) => stringAttribute({ span, key: "cloudflare.d1.response.served_by_colo" })));
  if (d1Spans.some((span) => !stringAttribute({ span, key: "cloudflare.d1.response.served_by_colo" }))) {
    issues.push("d1_service_colo_missing");
  }
  const statementSizes = d1Spans.map((span) => span.name === "d1_batch"
    ? spanMetric({ span, key: "db.operation.batch.size" }) : 1);
  if (statementSizes.includes(null)) {
    issues.push("d1_statement_count_missing");
  }
  return { ...bindingMetrics({ spans: d1Spans, handlerEnd }),
    sqlSumMs: sum(sqlDurations), statements: sum(statementSizes), serviceColos };
}

function mergeInvocations({ invocations, issues }: { invocations: NativeInvocation[]; issues: string[] }): NativeInvocation | null {
  if (!invocations.length) {
    return null;
  }
  const merged = { ...invocations[0] };
  for (const next of invocations.slice(1)) {
    for (const key of ["method", "pathname", "cpuMs", "wallMs", "ingressColo"] as const) {
      if (merged[key] !== null && next[key] !== null && merged[key] !== next[key]) {
        issues.push("conflicting_invocation_metadata");
      }
    }
    merged.method ??= next.method;
    merged.pathname ??= next.pathname;
    merged.cpuMs ??= next.cpuMs;
    merged.wallMs ??= next.wallMs;
    merged.ingressColo ??= next.ingressColo;
    merged.truncated ||= next.truncated;
  }
  return merged;
}

function bindingMetrics({ spans, handlerEnd }: { spans: NativeSpan[]; handlerEnd: number | null }): BindingMetrics {
  const durations = spans.map(spanDuration);
  const bindingSumMs = sum(durations);
  if (bindingSumMs === null) {
    return { calls: spans.length, bindingSumMs: null, activeUnionMs: null, overlapMs: null, afterHandlerUnionMs: null };
  }
  const intervals = spans.flatMap((span) => span.startMs !== null && span.endMs !== null ? [[span.startMs, span.endMs]] : []);
  const activeUnionMs = union(intervals);
  return { calls: spans.length, bindingSumMs, activeUnionMs, overlapMs: bindingSumMs - activeUnionMs,
    afterHandlerUnionMs: handlerEnd === null ? null : union(intervals.map(([start, end]) => [Math.max(start, handlerEnd), end]).filter(([start, end]) => end >= start)) };
}

function union(intervals: number[][]): number {
  let total = 0;
  let through = -Infinity;
  for (const [start, end] of intervals.toSorted((a, b) => a[0] - b[0])) {
    total += Math.max(0, end - Math.max(start, through));
    through = Math.max(through, end);
  }
  return total;
}

function matches({ span, selector }: { span: NativeSpan; selector: SpanSelector }): boolean {
  return (!selector.spanName || span.name === selector.spanName) &&
    (!selector.operationId || (span.name === "app.operation" && span.attributes["app.operation.id"] === selector.operationId));
}

function stringAttribute({ span, key }: { span: NativeSpan | undefined; key: string }): string | null {
  const value = span?.attributes[key];
  return typeof value === "string" ? value : null;
}

function codes(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => value !== null && /^[A-Z]{3}$/.test(value)))].sort();
}

function sum(values: (number | null)[]): number | null {
  return values.includes(null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

function checkCount({ value, min, max, code, issues, violations }: {
  value: number; min: number; max: number; code: string; issues: string[]; violations: string[];
}): void {
  if (value < min) {
    issues.push(`${code}_missing`);
  }
  if (value > max) {
    violations.push(`${code}_duplicated`);
  }
}

function status({ issues, violations }: { issues: string[]; violations: string[] }): AuditStatus {
  return violations.length ? "violation" : issues.length ? "insufficient" : "pass";
}

function assertContract(value: unknown): asserts value is TraceAuditContract {
  const contract = object(value);
  if (contract.version !== 1 || !Array.isArray(contract.scenarios) || !contract.scenarios.length || contract.scenarios.length > MAX_SCENARIOS) {
    throw new Error("Expected version 1 contract with 1–64 scenarios.");
  }
  const ids = new Set();
  for (const entry of contract.scenarios) {
    assertScenario(entry);
    if (ids.has(entry.id)) {
      throw new Error("Scenario identifiers must be unique.");
    }
    ids.add(entry.id);
  }
}

function assertScenario(entry: unknown): asserts entry is TraceScenario {
  const scenario = object(entry);
  const identity = object(scenario.identity);
  if (typeof scenario.id !== "string" || !IDENTIFIER.test(scenario.id) ||
    typeof scenario.population !== "string" || !scenario.population.trim() || scenario.population.length > 1000 ||
    !integer({ value: scenario.minimumSamples, minimum: 1 }) ||
    !countRange({ min: identity.min, max: identity.max, ceiling: 1 }) ||
    typeof scenario.requireStreamCompletion !== "boolean" || !Array.isArray(scenario.d1Budgets) || !scenario.d1Budgets.length ||
    !Array.isArray(scenario.featureReads)) {
    throw new Error("Invalid scenario: declare population, HTTP match, sample count, identity range (max 1), D1 budgets and streaming policy.");
  }
  assertScenarioMatch(scenario.match);
  for (const entry of scenario.d1Budgets) {
    const budget = object(entry);
    if (!integer({ value: budget.maxCalls, minimum: 0 }) || (budget.scope !== "invocation" && !selector(budget.scope))) {
      throw new Error("Invalid D1 budget: declare a scope and nonnegative maximum binding-call count.");
    }
  }
  for (const entry of scenario.featureReads) {
    const feature = object(entry);
    if (!selector(feature.selector) || !countRange({ min: feature.min, max: feature.max })) {
      throw new Error("Invalid feature-read selector or count range.");
    }
  }
}

function assertScenarioMatch(value: unknown): void {
  const match = object(value);
  if (typeof match.method !== "string" || !["GET", "HEAD", "POST"].includes(match.method) ||
    typeof match.pathname !== "string" || !match.pathname.startsWith("/") || /[?#]/.test(match.pathname) ||
    (match.operationId !== undefined && !name(match.operationId))) {
    throw new Error("Invalid scenario: declare population, HTTP match, sample count, identity range (max 1), D1 budgets and streaming policy.");
  }
}

function assertCapture(value: unknown): asserts value is TraceCapture {
  const capture = object(value);
  if (capture.version !== 1 || !validCollectionCoverage(capture.collection) || !Array.isArray(capture.samples) || capture.samples.length > MAX_SAMPLES) {
    throw new Error("Invalid capture: declare version 1, query coverage, positive sampling rate, event limit and up to 1000 samples.");
  }
  for (const entry of capture.samples) {
    assertCaptureSample(entry);
  }
}

function validCollectionCoverage(value: unknown): boolean {
  const collection = object(value);
  return ["COMPLETED", "STARTED", "unknown"].includes(String(collection.queryStatus)) &&
    typeof collection.truncated === "boolean" && typeof collection.headSamplingRate === "number" &&
    Number.isFinite(collection.headSamplingRate) && collection.headSamplingRate > 0 && collection.headSamplingRate <= 1 &&
    integer({ value: collection.eventLimit, minimum: 1 });
}

function assertCaptureSample(value: unknown): void {
  const sample = object(value);
  if (!name(sample.traceId) || !name(sample.requestId) || !name(sample.scenarioId) ||
    typeof sample.complete !== "boolean" || !integer({ value: sample.expectedSpanCount, minimum: 1 }) ||
    (sample.streamCompleteMs !== undefined && (typeof sample.streamCompleteMs !== "number" || !Number.isFinite(sample.streamCompleteMs) || sample.streamCompleteMs < 0))) {
    throw new Error("Invalid sample: declare invocation identity, scenario, completeness, span count and optional nonnegative stream duration.");
  }
}

function selector(value: unknown): boolean {
  const rule = object(value);
  return (name(rule.spanName) || name(rule.operationId)) &&
    (rule.spanName === undefined || name(rule.spanName)) && (rule.operationId === undefined || name(rule.operationId));
}

function name(value: unknown): boolean {
  return typeof value === "string" && value.length > 0 && value.length <= 256;
}

function countRange({ min, max, ceiling = Number.MAX_SAFE_INTEGER }: { min: unknown; max: unknown; ceiling?: number }): boolean {
  return integer({ value: min, minimum: 0 }) && integer({ value: max, minimum: 0 }) && Number(min) <= Number(max) && Number(max) <= ceiling;
}

function integer({ value, minimum }: { value: unknown; minimum: number }): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

interface InvocationEvidence {
  root: NativeSpan | undefined;
  request: NativeSpan | undefined;
  owned: NativeSpan[];
  invocation: NativeInvocation | null;
}
