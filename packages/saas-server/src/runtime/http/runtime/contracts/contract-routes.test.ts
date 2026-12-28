import { implement } from "@orpc/server";
import { Hono } from "hono";
import { beforeEach, describe, expect, expectTypeOf, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { PROBLEM_JSON_CONTENT_TYPE } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { assertOperationAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";

const { spanAttributes, recordException, fakeSpan } = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  const recordException = vi.fn();
  const span = {
    isTraced: true,
    recordException,
    setAttribute: vi.fn((key: string, value: unknown) => attributes.set(key, value)),
    setAttributes: vi.fn((values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        attributes.set(key, value);
      }
    }),
  };
  return { spanAttributes: attributes, recordException, fakeSpan: span };
});

vi.mock("server-only", () => ({}));
vi.mock("cloudflare:workers", async (importOriginal) => ({
  ...await importOriginal<object>(),
  tracing: { enterSpan: (_name: string, run: (span: typeof fakeSpan) => unknown) => run(fakeSpan) },
}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: (_c: unknown, next: () => Promise<void>) => next() }));
vi.mock("@xsaas/saas-server/runtime/utils/is-test-mode.ts", () => ({ isTestMode: () => false }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));

const { createContractRoutes } = await import("./contract-routes");
const { problemJsonErrorHandler } = await import("@xsaas/saas-server/runtime/http/middleware/problem-json.ts");
const { createApiOperation } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");
const apiOperation = createApiOperation({
  assertAudience: assertOperationAudience,
  authenticate: (_c, next) => next(),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "web", contextId: null }),
});
const { runWithPrincipal, toApiAudience } = await import("@xsaas/saas-server/runtime/operation/principal.ts");
const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");

beforeEach(() => {
  spanAttributes.clear();
  recordException.mockClear();
});

function fixture() {
  const transform = vi.fn((value: string) => value.trim());
  const handler = vi.fn(({ input }: { input: { body: { name: string }; params: { teamId: string }; query: { page: number } } }) => input);
  const contract = publicOperation({
    serverAction: false,
    operationId: "updateContractTeam", method: "PATCH", path: "/teams/{teamId}",
    scope: "teams:write", audience: "team", successStatus: 201,
    input: z.object({
      params: z.object({ teamId: z.string().max(64) }),
      query: z.object({ page: z.coerce.number().int().min(1).max(10).default(1) }),
      body: z.object({ name: z.string().min(1).max(100).transform(transform) }),
    }),
    output: z.object({
      params: z.object({ teamId: z.string() }),
      query: z.object({ page: z.number() }),
      body: z.object({ name: z.string() }),
    }),
  });
  const app = new Hono<ApiEnv>();
  app.onError(problemJsonErrorHandler);
  app.route("/", createContractRoutes({
    router: { updateContractTeam: implement(contract).handler(handler) },
    basePath: "", guard: apiOperation,
  }));
  async function request({
    scopes = ["teams:write"], teamId = "own", body = '{"name":"  value  "}', query = "?page=2",
  }: { scopes?: ApiScope[]; teamId?: string; body?: string; query?: string } = {}) {
    return runWithPrincipal({ kind: "api-key", keyId: "key", userId: "user", scopes, audience: toApiAudience(teamId) } as ApiPrincipal, () =>
      app.request(`${API_V1_BASE_PATH}/teams/own${query}`, {
        method: "PATCH", headers: { "content-type": "application/json", "cf-ray": "contract-request" }, body,
      }));
  }
  return { request, handler, transform };
}

describe("contract transport boundary", () => {
  test("infers required router context and creates it asynchronously for each Hono request", async () => {
    const contract = publicOperation({
      serverAction: false,
      operationId: "readContextLabel", method: "GET", path: "/context-label",
      scope: "teams:read", audience: "team", successStatus: 200,
      input: z.object({}), output: z.object({ label: z.string() }),
    });
    const router = {
      readContextLabel: implement(contract).$context<{ label: string }>().handler(({ context }) => ({ label: context.label })),
    };
    type Options = Parameters<typeof createContractRoutes<typeof router, object>>[0];
    expectTypeOf<Options>().toExtend<{ createContext: unknown }>();
    const app = new Hono<ApiEnv>().basePath(API_V1_BASE_PATH).route("/", createContractRoutes({
      router, basePath: API_V1_BASE_PATH, guard: () => [(_c, next) => next()],
      createContext: async (c) => ({ label: await Promise.resolve(c.req.header("x-context-label") ?? "") }),
    }));
    for (const label of ["first", "second"]) {
      const response = await app.request(`${API_V1_BASE_PATH}/context-label`, { headers: { "x-context-label": label } });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ label });
    }
  });

  test("uses the declared status and applies input transforms once", async () => {
    const { request, transform } = fixture();
    const response = await request();
    expect(response.status).toBe(201);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ params: { teamId: "own" }, query: { page: 2 }, body: { name: "value" } });
    expect(transform).toHaveBeenCalledTimes(1);
    expect(spanAttributes.get("app.operation.id")).toBe("updateContractTeam");
    expect(spanAttributes.get("app.operation.outcome")).toBe("ok");
    expect(recordException).not.toHaveBeenCalled();
  });

  test.each([{ scopes: [] }, { teamId: "other" }])("checks policy before parsing: %j", async (policy) => {
    const { request, handler } = fixture();
    const response = await request({ ...policy, body: "malformed" });
    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    expect(handler).not.toHaveBeenCalled();
  });

  test("reports missing body fields without exposing received values", async () => {
    const { request } = fixture();
    const response = await request({ body: '{}' });
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(await response.json()).toMatchObject({ errors: [{ in: "body", pointer: "/name", code: "required" }] });
    expect(spanAttributes.get("app.operation.outcome")).toBe("INPUT_PARSE_ERROR");
    expect(recordException).not.toHaveBeenCalled();
  });

  test("locates invalid query input and rejects repeated scalar parameters", async () => {
    for (const query of ["?page=11", "?page=2&page=3"]) {
      const { request } = fixture();
      const response = await request({ query });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ errors: [{ in: "query", pointer: "/page" }] });
    }
  });

  test.each([{ code: "NOT_FOUND", status: 404 }, { code: "FORBIDDEN", status: 403 }])("preserves service errors and problem media type: $code", async ({ code, status }) => {
    const { request, handler } = fixture();
    handler.mockImplementation(() => { throw new ActionError(code, "Unavailable team."); });
    const response = await request();
    expect(response.status).toBe(status);
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(response.headers.has("content-disposition")).toBe(false);
    expect(await response.json()).toMatchObject({ code, status, detail: "Unavailable team.", requestId: response.headers.get("x-request-id") });
    expect(response.headers.get("x-request-id")).toMatch(/^[\w-]+$/);
    expect(spanAttributes.get("app.operation.outcome")).toBe(code);
    expect(recordException).not.toHaveBeenCalled();
  });

  test.each([{ kind: "malformed", body: "{ private-invalid-input" }, { kind: "empty", body: "" }])("maps $kind JSON to the same problem response before calling the service", async ({ body }) => {
    const { request, handler } = fixture();
    const response = await request({ body });
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
    expect(response.headers.has("content-disposition")).toBe(false);
    const problem = await response.json();
    expect(problem).toMatchObject({ code: "INPUT_PARSE_ERROR", status: 400, requestId: response.headers.get("x-request-id") });
    expect(JSON.stringify(problem)).not.toContain("private-invalid-input");
    expect(handler).not.toHaveBeenCalled();
    expect(spanAttributes.get("app.operation.outcome")).toBe("INPUT_PARSE_ERROR");
    expect(recordException).not.toHaveBeenCalled();
  });

  test("records an unexpected procedure failure once after it becomes a problem response", async () => {
    const { request, handler } = fixture();
    const failure = new Error("database unavailable");
    handler.mockImplementation(() => { throw failure; });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await request();
      expect(response.status).toBe(500);
      expect(await response.json()).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
      expect(spanAttributes.get("app.operation.outcome")).toBe("INTERNAL_SERVER_ERROR");
      expect(recordException).toHaveBeenCalledExactlyOnceWith({
        name: failure.name, message: failure.message, stack: failure.stack,
      });
    } finally {
      logged.mockRestore();
    }
  });

  test("refuses invalid output without retaining sensitive values in the logged error", async () => {
    const { request, handler } = fixture();
    handler.mockImplementation(() => ({ params: { teamId: "own" }, query: { page: Number.NaN }, body: { name: "private-output" } }));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await request();
      expect(response.status).toBe(500);
      expect(response.headers.get("content-type")).toBe(PROBLEM_JSON_CONTENT_TYPE);
      expect(await response.json()).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
      expect(JSON.stringify(logged.mock.calls)).not.toContain("private-output");
      expect(JSON.stringify(logged.mock.calls)).not.toContain('"cause"');
      expect(recordException).toHaveBeenCalledOnce();
      expect(JSON.stringify(recordException.mock.calls)).not.toContain("private-output");
      expect(spanAttributes.get("app.operation.outcome")).toBe("INTERNAL_SERVER_ERROR");
    } finally {
      logged.mockRestore();
    }
  });
});
