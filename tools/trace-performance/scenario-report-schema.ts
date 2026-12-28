/** @aiPurpose Strict bounded browser-safe import validation for shared scenario reports. */
import { z } from "zod";
import { summarizeScenarioRequests } from "./scenario/scenario-summary.ts";
import { SCENARIO_LIMITS } from "./scenario-contracts.ts";
import type { ScenarioReport } from "./scenario-contracts.ts";

const count = z.number().int().nonnegative();
const metric = z.number().finite().nonnegative().nullable();
const finiteName = z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:/()[\] -]+$/);
const code = z.string().min(1).max(128).regex(/^[a-z0-9_]+$/);
const codes = z.array(code).max(128);
const colos = z.array(z.string().regex(/^[A-Z]{3}$/)).max(32);
const auditStatus = z.enum(["pass", "violation", "insufficient"]);
const completion = z.enum(["completed", "failed", "unfinished"]);
const binding = z.object({ calls: count, bindingSumMs: metric, activeUnionMs: metric, overlapMs: metric, afterHandlerUnionMs: metric }).strict();
const d1 = binding.extend({ sqlSumMs: metric, statements: metric, serviceColos: colos }).strict();
const alias = z.string().regex(/^(run|step|request|invocation|span)-[1-9][0-9]{0,5}$/);
const interaction = z.object({ id: alias, label: finiteName, kind: z.enum(["navigate", "click", "operation"]),
  startMs: z.number().finite().nonnegative(), endMs: metric, status: completion }).strict();
const auditSample = z.object({ sample: count, scenarioId: finiteName, status: auditStatus, issues: codes, violations: codes,
  identityValidations: count, featureReads: z.array(count).max(64), d1BudgetCalls: z.array(count).max(64), d1, kv: binding,
  cpuMs: metric, wallMs: metric, handlerResponseMs: metric, streamCompleteMs: metric, runtimeSpanMs: metric,
  executionColos: colos, ingressColos: colos }).strict();
const audit = z.object({ version: z.literal(1), status: auditStatus, issues: codes, headSamplingRate: z.number().positive().max(1),
  duplicateSpans: count, duplicateSamples: count,
  scenarios: z.array(z.object({ id: finiteName, status: auditStatus, observed: count, complete: count, required: count }).strict()).max(64),
  samples: z.array(auditSample).max(SCENARIO_LIMITS.requests) }).strict();
const request = z.object({ id: alias, interactionId: alias.nullable(), method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "OTHER"]),
  routeLabel: finiteName, category: z.enum(["document", "rsc", "api", "asset", "other"]), startMs: z.number().finite().nonnegative(),
  responseMs: metric, endMs: metric, status: completion, statusCode: z.number().int().min(100).max(599).nullable(),
  encodedBytes: metric, decodedBytes: metric, transferBytes: metric,
  cacheSource: z.enum(["service-worker", "browser-cache", "network", "unknown"]),
  edgeCache: z.enum(["HIT", "MISS", "BYPASS", "DYNAMIC", "EXPIRED", "STALE", "REVALIDATED", "UPDATING", "unknown"]),
  link: z.object({ status: z.enum(["exact", "missing", "ambiguous", "unavailable"]),
    reason: z.enum(["exact_cf_ray_method_path", "no_cf_ray", "no_native_match", "multiple_native_matches", "duplicate_browser_match", "method_path_mismatch", "cached_response_ray"]),
    invocationIds: z.array(alias).max(SCENARIO_LIMITS.requests) }).strict(),
}).strict();
const span = z.object({ id: alias, parentId: alias.nullable(), name: finiteName, operationId: finiteName.nullable(),
  startMs: metric, durationMs: metric, resource: z.enum(["d1", "kv", "r2", "fetch", "operation", "other"]),
  metrics: z.object({ sqlMs: metric, batchStatements: metric, rowsRead: metric, rowsWritten: metric }).strict() }).strict();
const invocation = z.object({ id: alias, durationMs: metric, cpuMs: metric, wallMs: metric, handlerResponseMs: metric, streamCompleteMs: metric,
  executionColos: colos, ingressColos: colos, coverage: z.object({ status: auditStatus, complete: z.boolean(), reasons: codes }).strict(),
  spans: z.array(span).max(SCENARIO_LIMITS.spans), resources: z.object({ logicalOperations: count, d1, kv: binding,
    fetchCalls: count, r2Calls: count, d1RowsRead: metric, d1RowsWritten: metric }).strict().nullable() }).strict();
const budgetSelector = z.object({ spanName: finiteName.optional(), operationId: finiteName.optional() }).strict()
  .refine((selector) => selector.spanName !== undefined || selector.operationId !== undefined);
const budgetPolicy = z.object({ id: finiteName, populationLabel: finiteName, minimumSamples: count,
  identity: z.object({ min: count, max: count }).strict(),
  d1Budgets: z.array(z.object({ scope: z.union([z.literal("invocation"), budgetSelector]), maxCalls: count }).strict()).max(64),
  featureReads: z.array(z.object({ selector: budgetSelector, min: count, max: count }).strict()).max(64),
  requireStreamCompletion: z.boolean() }).strict();
const reportSchema: z.ZodType<ScenarioReport> = z.object({
  version: z.literal(1), kind: z.literal("scenario-performance-report"),
  run: z.object({ id: alias, scenarioId: finiteName, durationMs: metric, status: completion, capturedAtMs: z.number().finite().nonnegative().optional(), environment: finiteName.optional(), release: finiteName.optional() }).strict(),
  policies: z.array(budgetPolicy).max(64).optional(),
  coverage: z.object({ status: auditStatus, reasons: codes, limitations: codes, headSamplingRate: z.number().positive().max(1), droppedRequests: count }).strict(),
  interactions: z.array(interaction).max(SCENARIO_LIMITS.interactions), requests: z.array(request).max(SCENARIO_LIMITS.requests),
  invocations: z.array(invocation).max(SCENARIO_LIMITS.requests),
  summary: z.object({ browserRequests: count, exactLinks: count, ambiguousLinks: count, missingLinks: count, invocations: count,
    logicalOperations: metric, d1Calls: metric, d1Statements: metric, kvCalls: metric, fetchCalls: metric, r2Calls: metric }).strict(), audit,
}).strict();

/** @aiPurpose Validate a shared report before rendering or using references. @aiUsage Accept parsed JSON or JSON text; malformed/private/oversize fields throw a generic error. */
export function parseScenarioReport(input: unknown): ScenarioReport {
  try {
    if (typeof input === "string") {
      if (new TextEncoder().encode(input).length > SCENARIO_LIMITS.fileBytes) {
        throw new Error("Oversize report.");
      }
      input = JSON.parse(input);
    } else if (new TextEncoder().encode(JSON.stringify(input)).length > SCENARIO_LIMITS.fileBytes) {
      throw new Error("Oversize report.");
    }
    const report = reportSchema.parse(input);
    validateReferences(report);
    return report;
  } catch {
    throw new Error("Invalid scenario report: expected bounded version 1 sanitized evidence.");
  }
}

function validateReferences(report: ScenarioReport): void {
  const expectedSummary = summarizeScenarioRequests({ report, requests: report.requests });
  if (Object.entries(expectedSummary).some(([key, value]) => report.summary[key as keyof ScenarioReport["summary"]] !== value)) {
    throw new Error("Inconsistent report summary.");
  }
  const interactionIds = uniqueIds(report.interactions);
  uniqueIds(report.requests);
  const invocationIds = uniqueIds(report.invocations);
  for (const request of report.requests) {
    if ((request.interactionId !== null && !interactionIds.has(request.interactionId)) || request.link.invocationIds.some((id) => !invocationIds.has(id)) ||
      (request.link.status === "exact" && request.link.invocationIds.length !== 1)) {
      throw new Error("Invalid report reference.");
    }
  }
  if (report.invocations.reduce((total, invocation) => total + invocation.spans.length, 0) > SCENARIO_LIMITS.spans) {
    throw new Error("Span limit exceeded.");
  }
  for (const invocation of report.invocations) {
    const spans = uniqueIds(invocation.spans);
    if (invocation.spans.some((span) => span.parentId !== null && !spans.has(span.parentId))) {
      throw new Error("Invalid span reference.");
    }
    validateSpanCycles(invocation.spans);
  }
}

function uniqueIds(rows: { id: string }[]): Set<string> {
  const ids = new Set(rows.map((row) => row.id));
  if (ids.size !== rows.length) {
    throw new Error("Duplicate report alias.");
  }
  return ids;
}

const privateRequest = request.omit({ routeLabel: true, link: true }).extend({
  pathname: z.string().min(1).max(2048).startsWith("/").refine((value) => !/[?#]/.test(value)),
  cfRay: z.string().regex(/^[a-f0-9]{16}(?:-[a-z]{3})?$/i).nullable(),
}).strict();
const browserSchema = z.object({ version: z.literal(1), kind: z.literal("scenario-browser-private"), scenarioId: finiteName, environment: finiteName.optional(), release: finiteName.optional(),
  startedAtMs: z.number().finite().nonnegative(), durationMs: metric, status: completion, issues: codes, droppedRequests: count, limitations: codes.optional(),
  interactions: z.array(interaction).max(SCENARIO_LIMITS.interactions), requests: z.array(privateRequest).max(SCENARIO_LIMITS.requests) }).strict();

/** @aiPurpose Validate bounded private browser metadata without accepting bodies or header dumps. @aiUsage Only the recorder/CLI should retain this private projection. */
export function parsePrivateBrowserRun(input: unknown): import("./scenario-contracts.ts").PrivateBrowserRun {
  const parsed = browserSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Invalid private scenario recording.");
  }
  return parsed.data;
}

const policySchema = z.object({ auditContract: z.custom<import("./contracts.ts").TraceAuditContract>(),
  routes: z.array(z.object({ pathname: z.string().min(1).max(512).startsWith("/").refine((value) => !/[?#]/.test(value)), label: finiteName,
    auditScenarioId: finiteName.optional() }).strict()).max(128),
  allowedSpanNames: z.array(finiteName).max(256), allowedOperationIds: z.array(finiteName).max(256),
  populationLabels: z.record(finiteName, finiteName).optional() }).strict();

/** @aiPurpose Validate static report release/matching policy. @aiUsage The native audit separately validates auditContract before evaluation. */
export function parseScenarioReportPolicy(input: unknown): import("./scenario-contracts.ts").ScenarioReportPolicy {
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Invalid scenario report policy.");
  }
  return parsed.data;
}

function validateSpanCycles(spans: ScenarioReport["invocations"][number]["spans"]): void {
  const byId = new Map(spans.map((span) => [span.id, span]));
  const complete = new Set<string>();
  for (const span of spans) {
    const current = new Set<string>();
    let id: string | null = span.id;
    while (id !== null && !complete.has(id)) {
      if (current.has(id)) {
        throw new Error("Cyclic span tree.");
      }
      current.add(id);
      id = byId.get(id)?.parentId ?? null;
    }
    for (const id of current) {
      complete.add(id);
    }
  }
}
