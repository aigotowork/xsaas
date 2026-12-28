/** @aiPurpose Prove exact correlation, bounded import, privacy, native audit reuse and selection summary semantics. */
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { NativeTelemetry } from "./contracts.ts";
import type { PrivateBrowserRun, ScenarioReportPolicy } from "./scenario-contracts.ts";
import { adaptNativeTelemetry } from "./telemetry.ts";
import { buildScenarioReport, summarizeScenarioRequests } from "./scenario-report.ts";
import { parseScenarioReport } from "./scenario-report-schema.ts";

function fixture() {
  const browser = JSON.parse(readFileSync(new URL("./scenario/example-browser.json", import.meta.url), "utf8")) as PrivateBrowserRun;
  const capture = JSON.parse(readFileSync(new URL("./scenario/example-capture.json", import.meta.url), "utf8"));
  const policy = JSON.parse(readFileSync(new URL("./scenario/example-policy.json", import.meta.url), "utf8")) as ScenarioReportPolicy;
  const native: NativeTelemetry = adaptNativeTelemetry(capture.telemetry);
  capture.telemetry = native;
  return { browser, capture, policy, native };
}

test("rich fixture is generated from real adapters and preserves all requests, independent roots and unknown values", () => {
  const report = buildScenarioReport(fixture());
  const expected = parseScenarioReport(readFileSync(new URL("./example-scenario-rich-report.json", import.meta.url), "utf8"));
  expect(report).toEqual(expected);
  expect(report.requests).toHaveLength(3);
  expect(report.requests.map((request) => request.link.status)).toEqual(["exact", "unavailable", "exact"]);
  expect(report.invocations).toHaveLength(2);
  expect(report.invocations[0]).toMatchObject({ handlerResponseMs: 100, streamCompleteMs: 150, coverage: { complete: true },
    resources: { d1: { calls: 3, statements: 4, sqlSumMs: 3, bindingSumMs: 90, overlapMs: 20 }, kv: { afterHandlerUnionMs: 40 } } });
  expect(report.invocations[1]).toMatchObject({ streamCompleteMs: null, coverage: { complete: false }, resources: { d1: { sqlSumMs: null, bindingSumMs: null } } });
  expect(report.summary.d1Calls).toBeNull();
  expect(report.run).toMatchObject({ capturedAtMs: 1000, environment: "fixture", release: "synthetic-v1" });
  expect(report.policies?.[0]).toMatchObject({ populationLabel: "verified-system-role-existing-personal", identity: { min: 1, max: 1 }, d1Budgets: [{ maxCalls: 3 }] });
});

test("exact service-worker response provenance remains eligible and normalized Ray suffix does not substitute native requestId", () => {
  const input = fixture();
  input.browser.requests[0].cfRay = "1111111111111111-hkg";
  expect(buildScenarioReport(input).requests[0].link.status).toBe("exact");
  for (const invocation of input.native.invocations) {
    invocation.rayId = null;
    invocation.requestId = "1111111111111111";
  }
  for (const span of input.native.spans) {
    delete span.attributes["cloudflare.ray_id"];
  }
  expect(buildScenarioReport(input).requests[0].link.status).toBe("missing");
});

test.each(["method", "path"] as const)("Ray with mismatched %s never links by timestamp proximity", (kind) => {
  const input = fixture();
  if (kind === "method") {
    input.browser.requests[0].method = "POST";
  } else {
    input.browser.requests[0].pathname = "/different";
  }
  expect(buildScenarioReport(input).requests[0].link).toMatchObject({ status: "missing", reason: "method_path_mismatch" });
});

test("duplicate browser Ray candidates are ambiguous and cannot double count native resources", () => {
  const input = fixture();
  input.browser.requests.push({ ...input.browser.requests[0], id: "request-4" });
  const report = buildScenarioReport(input);
  expect(report.requests[0].link).toMatchObject({ status: "ambiguous", reason: "duplicate_browser_match" });
  expect(report.requests[3].link.status).toBe("ambiguous");
  expect(report.summary.d1Calls).toBeNull();
});

test("two compatible native invocations with one Ray are ambiguous", () => {
  const input = fixture();
  const source = input.native.invocations[0];
  input.native.invocations.push({ ...source, traceId: "other-trace", requestId: "other-request" });
  const report = buildScenarioReport(input);
  expect(report.requests[0].link).toMatchObject({ status: "ambiguous", reason: "multiple_native_matches" });
  expect(report.requests[0].link.invocationIds).toHaveLength(2);
});

test("replayed native export deduplicates both invocation matching and D1 counts", () => {
  const input = fixture();
  input.native.spans.push(...structuredClone(input.native.spans));
  input.native.invocations.push(...structuredClone(input.native.invocations));
  const report = buildScenarioReport(input);
  expect(report.requests[0].link.status).toBe("exact");
  expect(report.invocations[0].resources?.d1.calls).toBe(3);
  expect(report.audit.duplicateSpans).toBeGreaterThan(0);
});

test("shared selector deduplicates invocation aliases and keeps incomplete selections unknown", () => {
  const report = buildScenarioReport(fixture());
  const complete = report.requests[0];
  expect(summarizeScenarioRequests({ report, requests: [complete] })).toMatchObject({ invocations: 1, logicalOperations: 1, d1Calls: 3, d1Statements: 4, kvCalls: 2 });
  expect(summarizeScenarioRequests({ report, requests: [complete, complete] }).d1Calls).toBe(3);
  expect(summarizeScenarioRequests({ report, requests: [report.requests[2]] }).d1Calls).toBeNull();
  expect(summarizeScenarioRequests({ report, requests: [] }).d1Calls).toBeNull();
  expect(summarizeScenarioRequests({ report, requests: report.requests })).toEqual(report.summary);
});

test("missing collection completeness is never manufactured from a closed root", () => {
  const input = fixture();
  input.capture.samples = [];
  const report = buildScenarioReport(input);
  expect(report.invocations[0].coverage.complete).toBe(false);
  expect(report.coverage.status).toBe("insufficient");
  expect(report.audit.samples[0].issues).toContain("invocation_partial_or_span_count_mismatch");
});

test("existing native identity budget violations remain visible without copying another engine", () => {
  const input = fixture();
  const duplicate = structuredClone(input.native.spans.find((span) => span.name === "app.auth.session.validate"));
  if (!duplicate) {
    throw new Error("Missing synthetic identity span.");
  }
  duplicate.spanId = "duplicate-auth";
  input.native.spans.push(duplicate);
  input.capture.samples[0].expectedSpanCount++;
  const report = buildScenarioReport(input);
  expect(report.coverage.status).toBe("violation");
  expect(report.audit.samples[0].violations).toContain("identity_validation_duplicated");
});

test("report aliases private identities, masks paths/names and releases only safe declared policy labels", () => {
  const input = fixture();
  const span = input.native.spans[0];
  span.name = "PRIVATE-SENTINEL";
  span.attributes["app.operation.id"] = "PRIVATE-SENTINEL";
  input.policy.auditContract.scenarios[0].population = "PRIVATE-POPULATION-TEXT";
  const report = buildScenarioReport(input);
  const text = JSON.stringify(report);
  for (const secret of ["PRIVATE-PATH-SENTINEL", "PRIVATE-SENTINEL", "fixture-trace", "fixture-request", "1111111111111111", "PRIVATE-POPULATION-TEXT", "/api/get-session"]) {
    expect(text).not.toContain(secret);
  }
});

test.each(["private-field", "bad-version", "duplicate-id", "dangling-link", "cyclic-span", "summary", "oversize"] as const)("strict importer rejects %s", (kind) => {
  const report = buildScenarioReport(fixture());
  let value: unknown = report;
  if (kind === "private-field") {
    value = { ...report, rawAuthorization: "PRIVATE-SENTINEL" };
  }
  if (kind === "bad-version") {
    value = { ...report, version: 2 };
  }
  if (kind === "duplicate-id") {
    report.requests.push(report.requests[0]);
  }
  if (kind === "dangling-link") {
    report.requests[0].link.invocationIds = ["invocation-999"];
  }
  if (kind === "cyclic-span") {
    report.invocations[0].spans[0].parentId = report.invocations[0].spans[0].id;
  }
  if (kind === "summary") {
    report.summary.browserRequests = 0;
  }
  if (kind === "oversize") {
    value = " ".repeat(8 * 1024 * 1024 + 1);
  }
  expect(() => parseScenarioReport(value)).toThrow("Invalid scenario report");
});

test("older optional provenance and policy fields can be absent", () => {
  const report = buildScenarioReport(fixture());
  delete report.run.capturedAtMs;
  delete report.run.environment;
  delete report.run.release;
  delete report.policies;
  expect(parseScenarioReport(report).policies).toBeUndefined();
});
