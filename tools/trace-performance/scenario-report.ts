/** @aiPurpose Build one sanitized scenario report and shared resource summary from private browser/native evidence. */
import type { NativeSpan, TraceCapture, TraceSample, TraceSampleReport } from "./contracts.ts";
import type { PrivateBrowserRequest, PrivateBrowserRun, ScenarioBudgetPolicy, ScenarioInvocation, ScenarioReport, ScenarioReportPolicy, ScenarioRequest, ScenarioSpan } from "./scenario-contracts.ts";
import { SCENARIO_LIMITS } from "./scenario-contracts.ts";
import { auditTracePerformance, parseTraceCapture, inspectTraceInvocation } from "./audit.ts";
import { adaptNativeTelemetry } from "./telemetry.ts";
import { nativeInvocationCandidates, correlateScenarioRequest } from "./scenario/scenario-correlation.ts";
import type { NativeCandidate } from "./scenario/scenario-correlation.ts";
import { parsePrivateBrowserRun, parseScenarioReport, parseScenarioReportPolicy } from "./scenario-report-schema.ts";
import { spanDuration, spanMetric, spanResource } from "./span-tree.ts";
import { summarizeScenarioRequests } from "./scenario/scenario-summary.ts";
export { summarizeScenarioRequests } from "./scenario/scenario-summary.ts";

/** @aiPurpose Correlate exact evidence, reuse native audit policy and release only safe aliases/metrics. @aiUsage Browser and capture are private inputs; persist only the returned shared report. */
export function buildScenarioReport({ browser: browserInput, capture: captureInput, policy: policyInput }: {
  browser: unknown; capture: unknown; policy: unknown;
}): ScenarioReport {
  const browser = parsePrivateBrowserRun(browserInput);
  const capture = parseTraceCapture(captureInput);
  const policy = parseScenarioReportPolicy(policyInput);
  const native = adaptNativeTelemetry(capture.telemetry);
  if (native.spans.length > SCENARIO_LIMITS.spans) {
    throw new Error("Native scenario span limit exceeded.");
  }
  const candidates = nativeInvocationCandidates(native);
  const links = browser.requests.map((request) => correlateScenarioRequest({ request, requests: browser.requests, candidates }));
  const relevant = candidates.filter((candidate) => links.some((link) => link.candidates.includes(candidate)));
  const aliases = new Map(relevant.map((candidate, index) => [candidate.key, `invocation-${index + 1}`]));
  const exactKeys = new Set(links.filter((link) => link.status === "exact").flatMap((link) => link.candidates.map((candidate) => candidate.key)));
  const samples = selectLinkedSamples({ capture, relevant, exactKeys, policy });
  const audit = auditTracePerformance({ contract: policy.auditContract, capture: { ...capture, telemetry: native, samples } });
  const uniqueSamples = [...new Map(samples.map((sample) => [sampleKey(sample), sample])).values()];
  const invocations = relevant.map((candidate) => {
    const sampleIndex = uniqueSamples.findIndex((sample) => sampleKey(sample) === candidate.key);
    const accepted = sampleIndex >= 0 ? audit.samples[sampleIndex] : undefined;
    const evidence = sampleIndex >= 0 ? uniqueSamples[sampleIndex] : undefined;
    const observation = evidence?.streamCompleteMs === undefined ? candidate.observation : inspectTraceInvocation({
      native, traceId: candidate.traceId, requestId: candidate.requestId, streamCompleteMs: evidence.streamCompleteMs,
    });
    return projectInvocation({ candidate: { ...candidate, observation }, id: aliases.get(candidate.key) ?? "invocation-1", accepted,
      exact: exactKeys.has(candidate.key), policy });
  });
  const requests = browser.requests.map((request, index) => projectBrowserRequest({ request, link: links[index], aliases, policy }));
  const reasons = reportCoverageReasons({ browser, requests, invocations, auditStatus: audit.status });
  const report: ScenarioReport = {
    version: 1, kind: "scenario-performance-report",
    run: { id: "run-1", scenarioId: browser.scenarioId, durationMs: browser.durationMs, status: browser.status, capturedAtMs: browser.startedAtMs, environment: browser.environment, release: browser.release },
    policies: projectPolicies(policy),
    coverage: { status: audit.status === "violation" ? "violation" : reasons.length ? "insufficient" : "pass",
      reasons: [...new Set(reasons)], limitations: browser.limitations ?? [], headSamplingRate: capture.collection.headSamplingRate, droppedRequests: browser.droppedRequests },
    interactions: browser.interactions, requests, invocations,
    summary: emptySummary(), audit,
  };
  report.summary = summarizeScenarioRequests({ report, requests });
  return parseScenarioReport(report);
}


function selectLinkedSamples({ capture, relevant, exactKeys, policy }: {
  capture: TraceCapture; relevant: NativeCandidate[]; exactKeys: Set<string>; policy: ScenarioReportPolicy;
}): TraceSample[] {
  const samples = capture.samples.filter((sample) => exactKeys.has(sampleKey(sample)));
  for (const candidate of relevant.filter((entry) => exactKeys.has(entry.key))) {
    if (!samples.some((sample) => sampleKey(sample) === candidate.key)) {
      const route = selectRoute({ pathname: candidate.pathname, policy });
      if (route?.auditScenarioId) {
        samples.push({ traceId: candidate.traceId, requestId: candidate.requestId, scenarioId: route.auditScenarioId,
          complete: false, expectedSpanCount: Math.max(1, candidate.observation.spans.length) });
      }
    }
  }
  return samples;
}

function projectBrowserRequest({ request, link, aliases, policy }: {
  request: PrivateBrowserRequest; link: ReturnType<typeof correlateScenarioRequest>;
  aliases: Map<string, string>; policy: ScenarioReportPolicy;
}): ScenarioRequest {
  const { pathname, cfRay: __privateRay, ...safe } = request;
  const route = selectRoute({ pathname, policy });
  return { ...safe, routeLabel: route?.label ?? "unmapped-route", link: {
    status: link.status, reason: link.reason, invocationIds: link.candidates.flatMap((candidate) => {
      const alias = aliases.get(candidate.key);
      return alias ? [alias] : [];
    }),
  } };
}

function reportCoverageReasons({ browser, requests, invocations, auditStatus }: {
  browser: PrivateBrowserRun; requests: ScenarioRequest[]; invocations: ScenarioInvocation[]; auditStatus: import("./contracts.ts").AuditStatus;
}): string[] {
  const reasons = [...browser.issues];
  if (requests.some((request) => request.link.status !== "exact")) {
    reasons.push("native_evidence_missing_or_ambiguous");
  }
  if (browser.status !== "completed" || requests.some((request) => request.status !== "completed")) {
    reasons.push("browser_run_or_request_incomplete");
  }
  if (auditStatus === "insufficient") {
    reasons.push("audit_evidence_insufficient");
  }
  if (invocations.some((invocation) => invocation.coverage.status === "insufficient")) {
    reasons.push("invocation_evidence_insufficient");
  }
  return reasons;
}

function projectInvocation({ candidate, id, accepted, exact, policy }: {
  candidate: NativeCandidate; id: string; accepted: TraceSampleReport | undefined; exact: boolean; policy: ScenarioReportPolicy;
}): ScenarioInvocation {
  const observation = candidate.observation;
  const spans = observation.spans;
  const aliases = new Map(spans.map((span, index) => [span.spanId, `span-${index + 1}`]));
  const d1Spans = spans.filter((span) => spanResource(span) === "d1");
  return {
    id, durationMs: observation.runtimeSpanMs, cpuMs: observation.cpuMs, wallMs: observation.wallMs,
    handlerResponseMs: observation.handlerResponseMs, streamCompleteMs: observation.streamCompleteMs,
    executionColos: observation.executionColos, ingressColos: observation.ingressColos,
    coverage: { status: exact && accepted ? accepted.status : "insufficient", complete: Boolean(exact && accepted && accepted.issues.length === 0),
      reasons: exact && accepted ? [...accepted.issues, ...accepted.violations] : [exact ? "scenario_population_unproven" : "request_link_ambiguous"] },
    spans: spans.map((span) => projectSpan({ span, aliases, rootStart: observation.root?.startMs ?? null, policy })),
    resources: observation.root ? {
      logicalOperations: spans.filter((span) => span.name === "app.operation").length, d1: observation.d1, kv: observation.kv,
      fetchCalls: spans.filter((span) => spanResource(span) === "fetch").length, r2Calls: spans.filter((span) => spanResource(span) === "r2").length,
      d1RowsRead: sumKnown(d1Spans.map((span) => spanMetric({ span, key: "cloudflare.d1.response.rows_read" }) ?? spanMetric({ span, key: "db.response.rows_read" }))),
      d1RowsWritten: sumKnown(d1Spans.map((span) => spanMetric({ span, key: "cloudflare.d1.response.rows_written" }) ?? spanMetric({ span, key: "db.response.rows_written" }))),
    } : null,
  };
}

function projectSpan({ span, aliases, rootStart, policy }: {
  span: NativeSpan; aliases: Map<string, string>; rootStart: number | null; policy: ScenarioReportPolicy;
}): ScenarioSpan {
  const operationId = span.attributes["app.operation.id"];
  return {
    id: aliases.get(span.spanId) ?? "span-1", parentId: span.parentSpanId ? aliases.get(span.parentSpanId) ?? null : null,
    name: policy.allowedSpanNames.includes(span.name) ? span.name : "other",
    operationId: typeof operationId === "string" && policy.allowedOperationIds.includes(operationId) ? operationId : null,
    startMs: rootStart !== null && span.startMs !== null && span.startMs >= rootStart ? span.startMs - rootStart : null,
    durationMs: spanDuration(span), resource: spanResource(span), metrics: {
      sqlMs: spanMetric({ span, key: "cloudflare.d1.response.sql_duration_ms" }),
      batchStatements: spanMetric({ span, key: "db.operation.batch.size" }),
      rowsRead: spanMetric({ span, key: "cloudflare.d1.response.rows_read" }) ?? spanMetric({ span, key: "db.response.rows_read" }),
      rowsWritten: spanMetric({ span, key: "cloudflare.d1.response.rows_written" }) ?? spanMetric({ span, key: "db.response.rows_written" }),
    },
  };
}

function selectRoute({ pathname, policy }: { pathname: string | null; policy: ScenarioReportPolicy }): ScenarioReportPolicy["routes"][number] | null {
  if (pathname === null) {
    return null;
  }
  const parts = pathname.split("/");
  const routes = policy.routes.filter((route) => {
    const template = route.pathname.split("/");
    return template.length === parts.length && template.every((part, index) => part.startsWith(":") ? parts[index].length > 0 : part === parts[index]);
  });
  return routes.length === 1 ? routes[0] : null;
}

function sampleKey(sample: Pick<TraceSample, "traceId" | "requestId">): string {
  return JSON.stringify([sample.traceId, sample.requestId]);
}

function sumKnown(values: (number | null)[]): number | null {
  return values.includes(null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

function emptySummary(): ScenarioReport["summary"] {
  return { browserRequests: 0, exactLinks: 0, ambiguousLinks: 0, missingLinks: 0, invocations: 0,
    logicalOperations: null, d1Calls: null, d1Statements: null, kvCalls: null, fetchCalls: null, r2Calls: null };
}

function projectPolicies(policy: ScenarioReportPolicy): ScenarioBudgetPolicy[] {
  return policy.auditContract.scenarios.map((scenario) => ({
    id: scenario.id, populationLabel: policy.populationLabels?.[scenario.id] ?? scenario.id,
    minimumSamples: scenario.minimumSamples, identity: { ...scenario.identity },
    d1Budgets: scenario.d1Budgets.map((budget) => ({ maxCalls: budget.maxCalls, scope: budget.scope === "invocation" ? "invocation" : safeBudgetSelector({ selector: budget.scope, policy }) })),
    featureReads: scenario.featureReads.map((rule) => ({ selector: safeBudgetSelector({ selector: rule.selector, policy }), min: rule.min, max: rule.max })),
    requireStreamCompletion: scenario.requireStreamCompletion,
  }));
}

function safeBudgetSelector({ selector, policy }: { selector: import("./contracts.ts").SpanSelector; policy: ScenarioReportPolicy }) {
  return {
    ...(selector.spanName === undefined ? {} : { spanName: policy.allowedSpanNames.includes(selector.spanName) ? selector.spanName : "other" }),
    ...(selector.operationId === undefined ? {} : { operationId: policy.allowedOperationIds.includes(selector.operationId) ? selector.operationId : "other" }),
  };
}
