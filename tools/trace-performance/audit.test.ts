/** @aiPurpose Exercise native telemetry acceptance, deterministic regressions, missing evidence and private CLI errors. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import type { NativeSpan, TraceAuditContract, TraceCapture } from "./contracts.ts";
import { auditTracePerformance } from "./audit.ts";
import { adaptNativeTelemetry } from "./telemetry.ts";

const BASE_CAPTURE = JSON.parse(readFileSync(new URL("./example-capture.json", import.meta.url), "utf8")) as TraceCapture;
const BASE_CONTRACT = JSON.parse(readFileSync(new URL("./example-contract.json", import.meta.url), "utf8")) as TraceAuditContract;
const CLI_PATH = fileURLToPath(new URL("../../packages/tooling/src/commands/audit-trace-performance.mjs", import.meta.url));
const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("native nested response separates overlapping binding time, SQL, handler, stream and deferred work", () => {
  const report = auditTracePerformance({ capture: BASE_CAPTURE, contract: BASE_CONTRACT });
  expect(report.status).toBe("pass");
  expect(report.samples[0]).toMatchObject({
    identityValidations: 1, d1BudgetCalls: [3], featureReads: [1],
    d1: { calls: 3, statements: 3, sqlSumMs: 3, bindingSumMs: 90, activeUnionMs: 70, overlapMs: 20, afterHandlerUnionMs: 0 },
    kv: { calls: 2, bindingSumMs: 43, afterHandlerUnionMs: 40 },
    handlerResponseMs: 100, runtimeSpanMs: 150, streamCompleteMs: 150, cpuMs: 8, wallMs: 220,
    ingressColos: ["HKG"], executionColos: ["NRT"],
  });
  expect(report.samples[0].d1.serviceColos).toEqual(["SJC"]);
});

test("raw source JSON strings, nested source attributes and canonical projection have the same meaning", () => {
  const fixture = setup();
  const events = fixture.native.spans.map((span) => ({ $metadata: {
    type: "span", traceId: span.traceId, spanId: span.spanId, spanName: span.name,
    parentSpanId: span.parentSpanId, requestId: span.requestId, startTime: span.startMs, endTime: span.endMs,
  }, source: JSON.stringify(span.attributes) }));
  const telemetry = { run: { status: "COMPLETED" }, events: { events }, invocations: {
    selected: fixture.native.invocations.map((invocation) => ({
      $metadata: { type: "cf-worker-event", traceId: invocation.traceId, requestId: invocation.requestId },
      $workers: { cpuTimeMs: invocation.cpuMs, wallTimeMs: invocation.wallMs, event: { request: {
        method: invocation.method, url: `https://fixture.invalid${invocation.pathname}`, cf: { colo: invocation.ingressColo },
      } } },
    })),
  } };
  fixture.capture.telemetry = telemetry;
  expect(auditTracePerformance(fixture)).toEqual(auditTracePerformance({ capture: BASE_CAPTURE, contract: BASE_CONTRACT }));
});

test("unique auth and feature spans reject deterministic repeated reads", () => {
  const fixture = setup();
  addSpan({ fixture, original: "auth", id: "second-auth" });
  addSpan({ fixture, original: "feature", id: "second-feature" });
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("violation");
  expect(report.samples[0].violations).toEqual(["identity_validation_duplicated", "feature_read_1_duplicated"]);
  expect(report.samples[0].issues).toEqual([]);
});

test("a fourth identity D1 call rejects its explicit population budget", () => {
  const fixture = setup();
  addSpan({ fixture, original: "d1-0", id: "fourth-identity-call" });
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("violation");
  expect(report.samples[0].d1BudgetCalls).toEqual([4]);
  expect(report.samples[0].violations).toContain("d1_budget_1_exceeded");
});

test("legitimate page reads are reported separately from the scoped identity cap", () => {
  const fixture = setup();
  const pageRead = addSpan({ fixture, original: "d1-0", id: "invitation-read" });
  pageRead.parentSpanId = "handler";
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("pass");
  expect(report.samples[0].d1.calls).toBe(4);
  expect(report.samples[0].d1BudgetCalls).toEqual([3]);
  fixture.contract.scenarios[0].d1Budgets.push({ scope: "invocation", maxCalls: 3 });
  expect(auditTracePerformance(fixture).samples[0].violations).toContain("d1_budget_2_exceeded");
});

test("one public-config operation with two feature-override D1 reads violates its operation budget", () => {
  const baseCapture = JSON.parse(readFileSync(new URL("./example-public-config-capture.json", import.meta.url), "utf8")) as TraceCapture;
  const baseContract = JSON.parse(readFileSync(new URL("./example-public-config-contract.json", import.meta.url), "utf8")) as TraceAuditContract;
  const fixture = setup({ baseCapture, baseContract });
  expect(auditTracePerformance(fixture).status).toBe("pass");
  addSpan({ fixture, original: "d1-0", id: "duplicate-feature-override-read" });
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("violation");
  expect(report.samples[0].featureReads).toEqual([1]);
  expect(report.samples[0].d1BudgetCalls).toEqual([2, 2]);
  expect(report.samples[0].violations).toEqual(["d1_budget_1_exceeded", "d1_budget_2_exceeded"]);
});

test("a D1 batch is one binding call with declared statement count and one SQL duration", () => {
  const fixture = setup();
  const batch = findSpan({ fixture, id: "d1-0" });
  batch.name = "d1_batch";
  batch.attributes["db.operation.batch.size"] = 4;
  const report = auditTracePerformance(fixture);
  expect(report.samples[0].d1).toMatchObject({ calls: 3, statements: 6, sqlSumMs: 3 });
  delete batch.attributes["db.operation.batch.size"];
  const incomplete = auditTracePerformance(fixture);
  expect(incomplete.samples[0].d1.statements).toBeNull();
  expect(incomplete.status).toBe("insufficient");
});

test("native get-session population can explicitly have zero application projection spans", () => {
  const fixture = setup();
  fixture.contract.scenarios[0].identity = { min: 0, max: 0 };
  fixture.contract.scenarios[0].d1Budgets = [{ scope: "invocation", maxCalls: 3 }];
  const auth = findSpan({ fixture, id: "auth" });
  auth.name = "native-session-container";
  expect(auditTracePerformance(fixture).status).toBe("pass");
});

test("replayed export spans and pageview samples do not inflate calls or satisfy sample minimums", () => {
  const fixture = setup();
  fixture.native.spans.push(structuredClone(findSpan({ fixture, id: "auth" })));
  fixture.capture.samples.push(structuredClone(fixture.capture.samples[0]));
  const report = auditTracePerformance(fixture);
  expect(report).toMatchObject({ status: "pass", duplicateSpans: 1, duplicateSamples: 1 });
  expect(report.samples).toHaveLength(1);
  expect(report.samples[0].identityValidations).toBe(1);
  fixture.contract.scenarios[0].minimumSamples = 2;
  expect(auditTracePerformance(fixture).status).toBe("insufficient");
});

test("two invocations within one trace remain two samples with separate identity counts", () => {
  const fixture = setup();
  const spans = structuredClone(fixture.native.spans);
  for (const span of spans) {
    span.spanId += "-next";
    if (span.parentSpanId) {
      span.parentSpanId += "-next";
    }
    if (span.requestId) {
      span.requestId = "second-request";
    }
  }
  fixture.native.spans.push(...spans);
  fixture.native.invocations.push({ ...fixture.native.invocations[0], requestId: "second-request" });
  fixture.capture.samples.push({ ...fixture.capture.samples[0], requestId: "second-request" });
  fixture.contract.scenarios[0].minimumSamples = 2;
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("pass");
  expect(report.samples.map((sample) => sample.identityValidations)).toEqual([1, 1]);
  expect(report.scenarios[0].complete).toBe(2);
});

test("conflicting duplicate span and scenario assignment cannot pass", () => {
  const fixture = setup();
  const duplicate = structuredClone(findSpan({ fixture, id: "auth" }));
  duplicate.endMs = 1084;
  fixture.native.spans.push(duplicate);
  fixture.capture.samples.push({ ...fixture.capture.samples[0], complete: false });
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("insufficient");
  expect(report.issues).toContain("conflicting_sample_assignment");
  expect(report.samples[0].issues).toContain("conflicting_span_identity");
});

test.each(["partial", "span-count", "orphan", "cycle", "root", "handler", "timing", "cpu-wall", "colo", "sql", "service-colo", "identity", "feature", "scope", "path", "operation", "stream"] as const)("missing %s evidence is insufficient", (kind) => {
  const fixture = setup();
  const auth = findSpan({ fixture, id: "auth" });
  const d1 = findSpan({ fixture, id: "d1-0" });
  const handler = findSpan({ fixture, id: "handler" });
  if (kind === "partial") {
    fixture.capture.samples[0].complete = false;
  }
  if (kind === "span-count") {
    fixture.capture.samples[0].expectedSpanCount++;
  }
  if (kind === "orphan") {
    d1.parentSpanId = "lost-parent";
  }
  if (kind === "cycle") {
    d1.parentSpanId = d1.spanId;
  }
  if (kind === "root") {
    findSpan({ fixture, id: "root" }).requestId = null;
  }
  if (kind === "handler") {
    handler.name = "missing-handler";
  }
  if (kind === "timing") {
    d1.endMs = null;
  }
  if (kind === "cpu-wall") {
    fixture.native.invocations[0].cpuMs = null;
    delete findSpan({ fixture, id: "root" }).attributes.cpu_time_ms;
  }
  if (kind === "colo") {
    for (const span of fixture.native.spans) {
      delete span.attributes["cloudflare.colo"];
    }
  }
  if (kind === "sql") {
    delete d1.attributes["cloudflare.d1.response.sql_duration_ms"];
  }
  if (kind === "service-colo") {
    delete d1.attributes["cloudflare.d1.response.served_by_colo"];
  }
  if (kind === "identity") {
    auth.name = "missing-identity";
  }
  if (kind === "feature") {
    findSpan({ fixture, id: "feature" }).attributes["app.operation.id"] = "anotherOperation";
  }
  if (kind === "scope") {
    fixture.contract.scenarios[0].d1Budgets[0].scope = { spanName: "missing-scope" };
  }
  if (kind === "path") {
    fixture.native.invocations[0].pathname = "/different";
  }
  if (kind === "operation") {
    fixture.contract.scenarios[0].match.operationId = "absentOperation";
  }
  if (kind === "stream") {
    delete fixture.capture.samples[0].streamCompleteMs;
  }
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("insufficient");
  expect(report.samples[0].issues.length).toBeGreaterThan(0);
});

test.each(["query", "native-query", "truncated", "limit", "reported-count", "invocation-truncated", "no-samples"] as const)("incomplete %s coverage never passes", (kind) => {
  const fixture = setup();
  if (kind === "query") {
    fixture.capture.collection.queryStatus = "STARTED";
  }
  if (kind === "native-query") {
    fixture.native.queryStatus = "STARTED";
  }
  if (kind === "truncated") {
    fixture.capture.collection.truncated = true;
  }
  if (kind === "limit") {
    fixture.capture.collection.eventLimit = fixture.native.eventCount;
  }
  if (kind === "reported-count") {
    fixture.native.reportedCount = fixture.native.eventCount + 1;
  }
  if (kind === "invocation-truncated") {
    fixture.native.invocations[0].truncated = true;
  }
  if (kind === "no-samples") {
    fixture.capture.samples = [];
  }
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("insufficient");
  expect(report.samples.every((sample) => sample.status === "insufficient")).toBe(true);
  expect(report.scenarios[0].complete).toBe(0);
});

test("every declared population needs coverage even when another population is compliant", () => {
  const fixture = setup();
  fixture.contract.scenarios.push({ ...structuredClone(fixture.contract.scenarios[0]), id: "custom-role" });
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("insufficient");
  expect(report.scenarios[1]).toMatchObject({ status: "insufficient", observed: 0, complete: 0 });
});

test("handler return and runtime span cannot substitute for missing stream completion", () => {
  const fixture = setup();
  delete fixture.capture.samples[0].streamCompleteMs;
  expect(auditTracePerformance(fixture).status).toBe("insufficient");
  fixture.contract.scenarios[0].requireStreamCompletion = false;
  expect(auditTracePerformance(fixture).samples[0]).toMatchObject({ handlerResponseMs: 100, runtimeSpanMs: 150, streamCompleteMs: null });
  expect(auditTracePerformance(fixture).status).toBe("pass");
  fixture.capture.samples[0].streamCompleteMs = 90;
  expect(auditTracePerformance(fixture).status).toBe("insufficient");
});

test("known violations remain failures when collection is also partial", () => {
  const fixture = setup();
  addSpan({ fixture, original: "auth", id: "duplicate" });
  fixture.capture.samples[0].complete = false;
  const report = auditTracePerformance(fixture);
  expect(report.status).toBe("violation");
  expect(report.samples[0].issues).toContain("invocation_partial_or_span_count_mismatch");
});

test("adapter and public report omit SQL, cookies, auth payloads, errors and request identifiers", () => {
  const fixture = setup();
  const secret = "PRIVATE-SENTINEL";
  const source = { ...findSpan({ fixture, id: "d1-0" }).attributes,
    "db.query.text": `SELECT * FROM auth_session WHERE token = '${secret}'`,
    "db.query.parameters": [secret], "app.untrusted": secret, exception: { message: secret },
  };
  const adapted = adaptNativeTelemetry({ events: [{ $metadata: { type: "span", traceId: "t", spanId: "s", spanName: "d1_all" }, source,
    $workers: { event: { request: { headers: { authorization: secret, cookie: secret }, body: secret } } } }] });
  expect(JSON.stringify(adapted)).not.toContain(secret);
  fixture.native.spans[0].attributes["app.operation.id"] = secret;
  const serialized = JSON.stringify(auditTracePerformance(fixture));
  for (const value of [secret, "fixture-trace", "fixture-request", "/en/dashboard/teams", "listTeams"]) {
    expect(serialized).not.toContain(value);
  }
});

test.each(["pass", "violation", "insufficient", "invalid"] as const)("real CLI preserves %s status and sanitized streams", (kind) => {
  const fixture = setup();
  if (kind === "violation") {
    addSpan({ fixture, original: "auth", id: "duplicate" });
  }
  if (kind === "insufficient") {
    fixture.capture.samples = [];
  }
  const directory = mkdtempSync(join(tmpdir(), "trace-audit-"));
  directories.push(directory);
  const input = join(directory, "capture.json");
  const contract = join(directory, "contract.json");
  writeFileSync(input, kind === "invalid" ? '{"private":"PRIVATE-SENTINEL"' : JSON.stringify(fixture.capture));
  writeFileSync(contract, JSON.stringify(fixture.contract));
  const result = spawnSync(process.execPath, [CLI_PATH, "--input", input, "--contract", contract], {
    encoding: "utf8", timeout: 10_000,
    env: { ...process.env, TRACE_AUDIT_INPUT: "/ignored-env-private", TRACE_AUDIT_CONTRACT: "/ignored-env-private" },
  });
  expect(result.status).toBe({ pass: 0, violation: 1, insufficient: 3, invalid: 2 }[kind]);
  expect(result.stderr).not.toContain("PRIVATE-SENTINEL");
  expect(result.stderr).not.toContain(directory);
  if (kind === "invalid") {
    expect(result.stdout).toBe("");
  } else {
    expect(JSON.parse(result.stdout).status).toBe(kind);
    expect(result.stderr).toBe("");
  }
});

test("CLI help and invalid arguments do not read environment credentials or echo private arguments", () => {
  const help = spawnSync(process.execPath, [CLI_PATH, "--help"], { encoding: "utf8", timeout: 10_000 });
  expect(help.status).toBe(0);
  expect(help.stdout).toContain("Exit: 0");
  const invalid = spawnSync(process.execPath, [CLI_PATH, "--PRIVATE-SENTINEL"], { encoding: "utf8", timeout: 10_000 });
  expect(invalid.status).toBe(2);
  expect(invalid.stderr).not.toContain("PRIVATE-SENTINEL");
  expect(invalid.stdout).toBe("");
});

function setup({ baseCapture = BASE_CAPTURE, baseContract = BASE_CONTRACT }: { baseCapture?: TraceCapture; baseContract?: TraceAuditContract } = {}) {
  const capture = structuredClone(baseCapture);
  const native = adaptNativeTelemetry(capture.telemetry);
  capture.telemetry = native;
  return { capture, native, contract: structuredClone(baseContract) };
}

function findSpan({ fixture, id }: { fixture: ReturnType<typeof setup>; id: string }): NativeSpan {
  const span = fixture.native.spans.find((entry) => entry.spanId === id);
  if (!span) {
    throw new Error("Missing synthetic fixture span.");
  }
  return span;
}

function addSpan({ fixture, original, id }: { fixture: ReturnType<typeof setup>; original: string; id: string }): NativeSpan {
  const added = { ...structuredClone(findSpan({ fixture, id: original })), spanId: id };
  fixture.native.spans.push(added);
  fixture.capture.samples[0].expectedSpanCount++;
  return added;
}
