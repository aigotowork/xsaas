/** @aiPurpose Verify page lifecycle recording, secret-free readonly collection, bounded files and actual CLI behavior. */
import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright";
import type { ScenarioRecorderPage } from "./scenario-recorder.ts";
import { afterEach, expect, expectTypeOf, test, vi } from "vitest";
import { createScenarioRecorder } from "./scenario-recorder.ts";
import { collectScenarioTelemetry } from "./scenario-collector.ts";
import { readScenarioJson, writeScenarioJson } from "./scenario-files.ts";
import { SCENARIO_LIMITS } from "../scenario-contracts.ts";

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("native Playwright Page satisfies the observation port", () => {
  expectTypeOf<Page>().toMatchTypeOf<ScenarioRecorderPage>();
});

test("recorder preserves multiple requests per real action boundary, safe headers, failure and unfinished requests", async () => {
  const page = new EventEmitter();
  let time = 1000;
  const recorder = createScenarioRecorder({ page, scenarioId: "teams-workflow", environment: "test", now: () => time });
  const headers: string[] = [];
  const request = browserRequest("https://fixture.invalid/en/dashboard?token=PRIVATE-SENTINEL");
  await recorder.step({ label: "Open dashboard", kind: "click", run: async () => {
    page.emit("request", request);
    time = 1010;
    page.emit("response", { request: () => request, status: () => 200, fromServiceWorker: () => true,
      headerValue: async (name: string) => { headers.push(name); return { "cf-ray": "ABCDEF0123456789-HKG", "content-type": "text/x-component", "cf-cache-status": "DYNAMIC" }[name] ?? null; } });
    const failed = browserRequest("https://fixture.invalid/api/read");
    page.emit("request", failed);
    page.emit("requestfailed", failed);
    page.emit("request", browserRequest("https://fixture.invalid/slow"));
    time = 1040;
    page.emit("requestfinished", request);
  } });
  const run = await recorder.stop();
  expect(run.requests).toHaveLength(3);
  expect(run.requests.map((row) => row.interactionId)).toEqual(["step-1", "step-1", "step-1"]);
  expect(run.requests.map((row) => row.status)).toEqual(["completed", "failed", "unfinished"]);
  expect(run.requests[0]).toMatchObject({ pathname: "/en/dashboard", cfRay: "abcdef0123456789", category: "rsc", cacheSource: "service-worker", encodedBytes: 12, transferBytes: 18, decodedBytes: null });
  expect(headers.sort()).toEqual(["cf-cache-status", "cf-ray", "content-type"]);
  expect(JSON.stringify(run)).not.toContain("PRIVATE-SENTINEL");
  expect(run.limitations).toContain("page_only_worker_network_unobserved");
  expect(page.listenerCount("request")).toBe(0);
  expect(await recorder.stop()).toEqual(run);
});

test("recorder bounds requests and reports dropped work rather than silently treating it as covered", async () => {
  const page = new EventEmitter();
  const recorder = createScenarioRecorder({ page, scenarioId: "bounded" });
  for (let index = 0; index < SCENARIO_LIMITS.requests + 2; index++) {
    page.emit("request", browserRequest("https://fixture.invalid/a"));
  }
  const run = await recorder.stop();
  expect(run.requests).toHaveLength(SCENARIO_LIMITS.requests);
  expect(run.droppedRequests).toBe(2);
  expect(run.issues).toContain("browser_request_limit");
});

test("failed steps rethrow the original error without recording its private text", async () => {
  const recorder = createScenarioRecorder({ page: new EventEmitter(), scenarioId: "failed" });
  const fault = new Error("PRIVATE-SENTINEL");
  await expect(recorder.step({ label: "Open teams", kind: "click", run: async () => { throw fault; } })).rejects.toBe(fault);
  const run = await recorder.stop();
  expect(run.status).toBe("failed");
  expect(run.interactions[0].status).toBe("failed");
  expect(JSON.stringify(run)).not.toContain("PRIVATE-SENTINEL");
});

test("readonly collector sends one bounded native query and projects in memory before persistence", async () => {
  const raw = JSON.parse(await readFile(new URL("../example-capture.json", import.meta.url), "utf8"));
  raw.telemetry.result.events.events[0].source["db.query.text"] = "SELECT 'PRIVATE-SENTINEL'";
  raw.telemetry.result.events.events[0].source["db.response.rows_read"] = "PRIVATE-SENTINEL";
  raw.telemetry.result.events.events[0].$metadata.spanName = "fetch https://private.invalid?token=PRIVATE-SENTINEL";
  const fetchImpl = vi.fn(async (__url: RequestInfo | URL, __init?: RequestInit) => Response.json(raw.telemetry));
  const capture = await collectScenarioTelemetry({ ...collectionArgs(), fetchImpl });
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  const [url, init] = fetchImpl.mock.calls[0];
  expect(String(url)).toBe(`https://api.cloudflare.com/client/v4/accounts/${"a".repeat(32)}/workers/observability/telemetry/query`);
  expect(init?.method).toBe("POST");
  expect(init?.redirect).toBe("error");
  expect(init?.headers).toMatchObject({ Authorization: "Bearer synthetic-token" });
  const query = JSON.parse(String(init?.body));
  expect(query.view).toBe("events");
  expect(capture.telemetry).toMatchObject({ spans: expect.arrayContaining([expect.objectContaining({ name: "app.request" })]) });
  expect(query.timeframe).toEqual({ from: 1000, to: 2000 });
  expect(query.parameters.filters[0]).toEqual({ key: "$metadata.service", type: "string", operation: "eq", value: "fixture-worker" });
  expect(capture.samples).toEqual([]);
  expect(capture.collection.queryStatus).toBe("COMPLETED");
  expect(JSON.stringify(capture)).not.toMatch(/PRIVATE-SENTINEL|synthetic-token|db.query.text/);
});

test.each(["account", "time", "limit", "token"] as const)("invalid %s collection input never dispatches", async (kind) => {
  const args = collectionArgs();
  if (kind === "account") {
    args.accountId = "wrong";
  }
  if (kind === "time") {
    args.toMs = args.fromMs + SCENARIO_LIMITS.windowMs + 1;
  }
  if (kind === "limit") {
    args.limit = SCENARIO_LIMITS.events + 1;
  }
  if (kind === "token") {
    args.token = "";
  }
  const fetchImpl = vi.fn(async () => Response.json({}));
  await expect(collectScenarioTelemetry({ ...args, fetchImpl })).rejects.toThrow();
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("provider failures and invalid raw JSON never expose private provider bodies/errors", async () => {
  for (const fetchImpl of [
    async () => new Response("PRIVATE-SENTINEL", { status: 403 }),
    async () => new Response("PRIVATE-SENTINEL"),
    async () => { throw new Error("PRIVATE-SENTINEL"); },
  ]) {
    await expect(collectScenarioTelemetry({ ...collectionArgs(), fetchImpl })).rejects.toThrow("private provider details omitted");
  }
});

test("oversize provider streams are cancelled before JSON parsing", async () => {
  let cancelled = false;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(SCENARIO_LIMITS.fileBytes + 1)); }, cancel() { cancelled = true; } });
  await expect(collectScenarioTelemetry({ ...collectionArgs(), fetchImpl: async () => new Response(body) })).rejects.toThrow();
  expect(cancelled).toBe(true);
});

test("invocation-only native exports retain explicit absent-span evidence", async () => {
  const raw = JSON.parse(await readFile(new URL("../example-capture.json", import.meta.url), "utf8"));
  raw.telemetry.result.events.events = raw.telemetry.result.events.events.filter((row: { $metadata: { type: string } }) => row.$metadata.type !== "span");
  raw.telemetry.result.events.count = raw.telemetry.result.events.events.length;
  const capture = await collectScenarioTelemetry({ ...collectionArgs(), fetchImpl: async () => Response.json(raw.telemetry) });
  expect(capture.telemetry).toMatchObject({ spans: [], issues: ["native_span_samples_absent"] });
  expect(capture.collection.queryStatus).toBe("COMPLETED");
  expect(capture.samples).toEqual([]);
});

test("query started/at-limit capture preserves partial coverage and never invents complete samples", async () => {
  const raw = JSON.parse(await readFile(new URL("../example-capture.json", import.meta.url), "utf8"));
  raw.telemetry.result.run.status = "STARTED";
  const capture = await collectScenarioTelemetry({ ...collectionArgs(), limit: 1, fetchImpl: async () => Response.json(raw.telemetry) });
  expect(capture.collection).toMatchObject({ queryStatus: "STARTED", truncated: true });
  expect(capture.samples).toEqual([]);
});

test("private JSON persistence is mode0600, bounded, and refuses to overwrite existing evidence", async () => {
  const directory = await temporaryDirectory();
  const path = join(directory, "private.json");
  await writeScenarioJson({ path, value: { version: 1 } });
  expect((await stat(path)).mode & 0o777).toBe(0o600);
  expect(await readScenarioJson(path)).toEqual({ version: 1 });
  await expect(writeScenarioJson({ path, value: { version: 2 } })).rejects.toThrow();
  expect(await readScenarioJson(path)).toEqual({ version: 1 });
  await writeFile(join(directory, "large.json"), " ".repeat(SCENARIO_LIMITS.fileBytes + 1));
  await expect(readScenarioJson(join(directory, "large.json"))).rejects.toThrow();
});

test("actual local report CLI returns sanitized partial JSON and writes only an exclusive private output", async () => {
  const directory = await temporaryDirectory();
  const output = join(directory, "report.json");
  const script = fileURLToPath(new URL("../../../packages/tooling/src/commands/build-scenario-report.mjs", import.meta.url));
  const root = fileURLToPath(new URL("./", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--browser", join(root, "example-browser.json"), "--capture", join(root, "example-capture.json"), "--policy", join(root, "example-policy.json"), "--output", output], { encoding: "utf8", timeout: 10_000 });
  expect(result.status).toBe(3);
  expect(result.stdout).toBe("");
  expect(result.stderr).toBe("");
  expect((await stat(output)).mode & 0o777).toBe(0o600);
  const report = await readFile(output, "utf8");
  expect(report).not.toMatch(/fixture-request|fixture-trace|PRIVATE-PATH-SENTINEL/);
  const invalid = spawnSync(process.execPath, [script, "--browser", "/PRIVATE-SENTINEL"], { encoding: "utf8", timeout: 10_000 });
  expect(invalid.status).toBe(2);
  expect(invalid.stderr).not.toContain("PRIVATE-SENTINEL");
});

function browserRequest(url: string) {
  return { url: () => url, method: () => "GET", resourceType: () => "fetch", sizes: async () => ({ responseBodySize: 12, responseHeadersSize: 6 }),
    postData: () => { throw new Error("PRIVATE-BODY-MUST-NOT-BE-READ"); }, headers: () => { throw new Error("PRIVATE-HEADERS-MUST-NOT-BE-READ"); } };
}

function collectionArgs() {
  return { accountId: "a".repeat(32), service: "fixture-worker", fromMs: 1000, toMs: 2000, token: "synthetic-token", limit: 100 };
}

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "scenario-evidence-"));
  directories.push(directory);
  return directory;
}
