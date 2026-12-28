/** @aiPurpose Preserve private inspector admission, bounded input and execution envelopes through native HTTP. */
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";
import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { databaseInspectorContract } from "@xsaas/saas-server/contracts/browser/database-inspector.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { PROBLEM_JSON_CONTENT_TYPE } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingBalancesInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/billing.ts";

const mocks = vi.hoisted(() => ({ cookie: vi.fn(), live: vi.fn(), provider: vi.fn(), scenario: vi.fn(), explore: vi.fn(), list: vi.fn(), describe: vi.fn() }));
const CORRELATION = { requestId: "request-1", diagnostics: "metrics-and-plan" };
const LOCALE = ENABLED_LOCALES[0];
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));

import { databaseInspectorRouter } from "./database-inspector";

const app = new Hono<ApiEnv>().basePath(API_BASE_PATH);
app.onError(problemJsonErrorHandler);
const browserHttpOperation = createBrowserHttpOperation({
  readCookieSession: mocks.cookie,
  isLiveAdmin: ({ userId }) => mocks.live(userId),
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
});
app.route("/", createContractRoutes({
  router: databaseInspectorRouter,
  basePath: API_BASE_PATH,
  guard: browserHttpOperation,
  createContext: () => {
    mocks.provider();
    return { inspector: { run: mocks.scenario, explore: mocks.explore, list: mocks.list, describe: mocks.describe } };
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.cookie.mockResolvedValue({ userId: "staff", user: { role: "admin" } });
  mocks.live.mockResolvedValue(true);
  mocks.scenario.mockResolvedValue({ columns: [], rows: [], executedAt: new Date().toISOString(), truncated: false, source: "test" });
  mocks.explore.mockResolvedValue({ run: { id: "run-1", requestId: CORRELATION.requestId, status: "completed", failureCode: null }, result: { rows: [] } });
});

describe.each(["runDatabaseScenario", "runDatabaseScenarioExecution"] as const)("%s HTTP boundary", (operation) => {
  const execute = operation === "runDatabaseScenario" ? mocks.scenario : mocks.explore;
  const otherExecute = operation === "runDatabaseScenario" ? mocks.explore : mocks.scenario;
  const input = { id: "scheduled-jobs", parameters: {}, locale: LOCALE, ...(operation === "runDatabaseScenarioExecution" ? CORRELATION : {}) };

  test("anonymous and bearer-only requests stop before body parsing or execution", async () => {
    mocks.cookie.mockResolvedValue(null);
    const cloneRequest = vi.spyOn(Request.prototype, "clone");
    try {
      expect((await request({ body: "invalid-json" })).status).toBe(401);
      expect((await request({ authorization: "Bearer example", body: "invalid-json" })).status).toBe(401);
      expect(cloneRequest).not.toHaveBeenCalled();
    } finally {
      cloneRequest.mockRestore();
    }
    expect(mocks.live).not.toHaveBeenCalled();
    expect(mocks.cookie).toHaveBeenCalledTimes(2);
    expect(mocks.provider).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(otherExecute).not.toHaveBeenCalled();
  });

  test("members and demoted administrators cannot read through a cached admin cookie", async () => {
    mocks.live.mockResolvedValue(false);
    const response = await request({ body: "invalid-json" });
    expect(response.status).toBe(403);
    expect(mocks.live).toHaveBeenCalledWith("staff");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.provider).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  test.each([
    { authorization: "Bearer example", status: 400, providerCalls: 0 },
    { origin: "https://other.example", status: 403, providerCalls: 0 },
    { origin: "", status: 403, providerCalls: 0 },
    { contentType: "text/plain", status: 415, providerCalls: 0 },
    { body: "invalid-json", status: 400, providerCalls: 1 },
    { body: "x".repeat(8193), status: 413, providerCalls: 0 },
  ])("invalid transport returns $status before execution", async ({ status, providerCalls, ...options }) => {
    const response = await request(options);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(await response.json()).toMatchObject({ status, code: expect.any(String) });
    expect(mocks.provider).toHaveBeenCalledTimes(providerCalls);
    expect(execute).not.toHaveBeenCalled();
  });

  test.each([
    { id: "SELECT * FROM user" },
    { parameters: { type: "x".repeat(256) } },
    { parameters: Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`key${index}`, "value"])) },
    { parameters: { limit: 10 } },
    { locale: "unsupported" },
    { locale: undefined },
    { extra: true },
  ])("invalid input is rejected before execution: %j", async (extra) => {
    const response = await request({ body: JSON.stringify({ ...input, ...extra }) });
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(execute).not.toHaveBeenCalled();
  });

  test("authorized execution receives the explicit locale and returns the native DTO", async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(execute).toHaveBeenCalledWith(input);
    expect(otherExecute).not.toHaveBeenCalled();
    expect(mocks.cookie).toHaveBeenCalledTimes(1);
    expect(mocks.live).toHaveBeenCalledTimes(1);
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual(await execute.mock.results[0].value);
  });

  test("per-scenario parameter failures remain 400 and storage errors are generic problems", async () => {
    const parsed = billingBalancesInput.parameters.safeParse({});
    if (parsed.success) {
      throw new Error("Missing workspace must be invalid.");
    }
    execute.mockRejectedValueOnce(new z.ZodError(parsed.error.issues));
    expect((await request()).status).toBe(400);
    execute.mockRejectedValueOnce(new Error("sensitive database details"));
    const response = await request();
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(JSON.stringify(await response.json())).not.toContain("sensitive database details");
  });

  function request({ origin = "https://app.example", contentType = "application/json", body = JSON.stringify(input), authorization }: {
    origin?: string; contentType?: string; body?: string; authorization?: string;
  } = {}): Response | Promise<Response> {
    const path = databaseInspectorContract[operation]["~orpc"].route.path;
    if (!path) {
      throw new Error("Inspector operation requires an HTTP path.");
    }
    return app.request(`https://app.example${path}`, {
      method: "POST", headers: { origin, "content-type": contentType, ...(authorization ? { authorization } : {}) }, body,
    });
  }
});

test("query failure remains a correlated execution envelope instead of a transport error", async () => {
  const failure = { run: { id: "run-failed", requestId: CORRELATION.requestId, status: "failed", failureCode: "QUERY_FAILED" }, result: null, diagnostics: { statements: [] } };
  mocks.explore.mockResolvedValueOnce(failure);
  const response = await app.request("https://app.example/api/browser/database/explore", {
    method: "POST", headers: { origin: "https://app.example", "content-type": "application/json" },
    body: JSON.stringify({ ...CORRELATION, id: "scheduled-jobs", parameters: {}, locale: LOCALE }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual(failure);
});

test.each([
  { requestId: "" }, { requestId: "x".repeat(129) }, { diagnostics: "arbitrary-sql" },
])("invalid explorer correlation and diagnostics stop before execution", async (extra) => {
  const response = await app.request("https://app.example/api/browser/database/explore", {
    method: "POST", headers: { origin: "https://app.example", "content-type": "application/json" },
    body: JSON.stringify({ ...CORRELATION, id: "team-members", parameters: { teamId: "team-example" }, locale: LOCALE, ...extra }),
  });
  expect(response.status).toBe(400);
  expect(mocks.explore).not.toHaveBeenCalled();
});
