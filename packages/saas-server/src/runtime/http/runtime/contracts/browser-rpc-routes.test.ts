import { implement } from "@orpc/server";
import { afterEach, expect, test, vi } from "vitest";
import { Hono } from "hono";
import type { ApiEnv } from "../../types";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { browserProblemSchema } from "@xsaas/saas-server/contracts/browser-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { createBrowserHttpOperation } from "../browser-operation";
import { createBrowserRpcRoutes } from "./browser-rpc-routes";
import { createBrowserHttpAction, createBrowserRpcClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";
import { getScopedCookieSessionReader } from "@xsaas/saas-server/modules/identity/auth/cookie-session-scope.ts";
import { hasRequestTransport } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { translateMessage } from "@xsaas/i18n/translator.ts";
import { resolveKeyedProblemDetail } from "@xsaas/saas-server/runtime/operation/error-details.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));
vi.mock("@xsaas/saas-cloudflare/observability/operation.ts", () => ({
  OPERATION_ATTRIBUTES: { outcome: "outcome" },
  recordOperationError: vi.fn(),
  withOperationSpan: ({ run }: { run: (span: { isTraced: false; setAttribute(): void }) => Promise<unknown> }) => run({ isTraced: false, setAttribute() {} }),
}));

const ORIGIN = "https://transport.example.test";
const payload = z.object({ date: z.date(), values: z.map(z.string().max(40), z.set(z.number())), missing: z.undefined(), image: z.file() });

function nativeContract({ browserAction }: { browserAction?: false }) {
  return {
    echoNative: browserOperation({ operationId: "echoNative", serverAction: "transport-test", browserAction, auth: "none", input: payload, output: payload }),
    failOutput: browserOperation({ operationId: "failOutput", serverAction: "transport-test", browserAction, auth: "none", input: z.void(), output: z.object({ secret: z.string().min(100) }) }),
    refuse: browserOperation({ operationId: "refuse", serverAction: "transport-test", browserAction, auth: "none", input: z.object({ token: z.string().max(128) }), output: z.void() }),
    identity: browserOperation({ operationId: "identity", serverAction: "transport-test", browserAction, auth: "session", input: z.void(), output: z.void() }),
  };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function setup({ refusal, pathname = "/", browserAction }: { refusal?: Error; pathname?: string; browserAction?: false } = {}) {
  const contract = nativeContract({ browserAction });
  const providers = vi.fn(() => {
    expect(getScopedCookieSessionReader()).toBeTypeOf("function");
    expect(hasRequestTransport()).toBe(true);
    return {};
  });
  const echo = vi.fn(({ input }: { input: z.output<typeof payload> }) => {
    expect(getScopedCookieSessionReader()).toBeTypeOf("function");
    expect(hasRequestTransport()).toBe(true);
    return input;
  });
  const readCookieSession = vi.fn(async () => null);
  const implementation = implement(contract).$context<{ operation: OperationContext }>().use(operationMiddleware);
  const router = implementation.router({
    echoNative: implementation.echoNative.handler(echo),
    failOutput: implementation.failOutput.handler(() => ({ secret: "one-time-secret-must-not-leak" })),
    refuse: implementation.refuse.handler(() => {
      if (refusal) {
        throw refusal;
      }
    }),
    identity: implementation.identity.handler(() => undefined),
  });
  const guard = createBrowserHttpOperation({
    readCookieSession, isLiveAdmin: async () => false,
    createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
  });
  const app = new Hono<ApiEnv>().route("/", createBrowserRpcRoutes({ router, guard, createContext: providers }));
  const responses: Response[] = [];
  vi.stubGlobal("location", { origin: ORIGIN, pathname });
  vi.stubGlobal("fetch", async (request: Request, init: RequestInit) => {
    const headers = new Headers(request.headers);
    headers.set("origin", ORIGIN);
    const response = await app.fetch(new Request(request, { ...init, headers }));
    responses.push(response.clone());
    return response;
  });
  return { app, echo, providers, readCookieSession, responses, client: createBrowserRpcClient({ contract }) };
}

test.each([undefined, false] as const)("native cookie HTTP preserves providers and native values with browserAction=%s", async (browserAction) => {
  const { client, responses, providers, echo } = setup({ browserAction });
  const input = { date: new Date("2026-01-02T03:04:05.000Z"), values: new Map([["one", new Set([1, 2])]]), missing: undefined, image: new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg", { type: "image/jpeg" }) };
  const result = await client.echoNative(input);
  expect(echo).toHaveBeenCalledTimes(1);
  const { image: sourceFile, ...expectedStructure } = input;
  const { image: receivedFile, ...receivedStructure } = echo.mock.calls[0][0].input;
  const { image: returnedFile, ...returnedStructure } = result;
  expect(receivedStructure).toStrictEqual(expectedStructure);
  expect(returnedStructure).toStrictEqual(expectedStructure);
  expect(result.date).toEqual(input.date);
  expect(result.values).toEqual(input.values);
  expect(result).toHaveProperty("missing", undefined);
  for (const file of [receivedFile, returnedFile]) {
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe(sourceFile.name);
    expect(file.type).toBe(sourceFile.type);
    expect(file.size).toBe(sourceFile.size);
    expect(await file.arrayBuffer()).toEqual(await sourceFile.arrayBuffer());
    expect(Number.isFinite(file.lastModified)).toBe(true);
  }
  expect(providers).toHaveBeenCalledTimes(1);
  expect(responses[0].headers.get("cache-control")).toContain("no-store");
  expect(getScopedCookieSessionReader()).toBeUndefined();
  expect(hasRequestTransport()).toBe(false);
});

test.each([undefined, false] as const)("cross-origin and bearer requests never construct providers or decode input with browserAction=%s", async (browserAction) => {
  const { app, providers, readCookieSession } = setup({ browserAction });
  for (const headers of [
    new Headers({ origin: "https://foreign.example.test", "content-type": "application/json" }),
    new Headers({ origin: ORIGIN, authorization: "Bearer machine-secret", "content-type": "application/json" }),
  ]) {
    const response = await app.request("/api/browser/operations/echoNative", { method: "POST", headers, body: "not-json" });
    expect([400, 403]).toContain(response.status);
    expect(response.headers.get("cache-control")).toContain("no-store");
  }
  expect(providers).not.toHaveBeenCalled();
  expect(readCookieSession).not.toHaveBeenCalled();
});

test("native response validation hides a newly issued secret on both wire and Action feedback", async () => {
  const { client, responses } = setup();
  const action = createBrowserHttpAction({ call: client.failOutput });
  const result = await action();
  expect(result.serverError?.code).toBe("INTERNAL_SERVER_ERROR");
  expect(JSON.stringify(result)).not.toContain("one-time-secret");
  expect(await responses[0].text()).not.toContain("one-time-secret");
});

test.each(["null", "{ malformed-private-value", '{"json":{}}'])("malformed or invalid native inputs stay value-free 400 responses: %s", async (body) => {
  const { app, echo } = setup();
  const response = await app.request(`${ORIGIN}/api/browser/operations/echoNative`, {
    method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body,
  });
  expect(response.status).toBe(400);
  expect(response.headers.get("content-type")).toContain("application/problem+json");
  const problem = await response.json();
  expect(problem).toMatchObject({ code: "INPUT_PARSE_ERROR", status: 400 });
  expect(JSON.stringify(problem)).not.toContain("malformed-private-value");
  expect(echo).not.toHaveBeenCalled();
});

test("native schema failures expose localized field paths without validation causes or received values", async () => {
  const { app, echo } = setup();
  const response = await app.request(`${ORIGIN}/api/browser/operations/echoNative`, {
    method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ json: { date: "received-private-value" } }),
  });
  expect(response.status).toBe(400);
  const problem = await response.json();
  const feedback = browserProblemSchema.parse(problem);
  expect(feedback.validationIssues).toContainEqual({ path: ["date"], message: expect.any(String) });
  expect(JSON.stringify(problem)).not.toMatch(/received-private-value|Validation\./);
  expect(problem).not.toHaveProperty("cause");
  expect(echo).not.toHaveBeenCalled();
});

test.each(ENABLED_LOCALES.flatMap((locale) => [
  { locale, code: "PRECONDITION_FAILED", status: 409, reason: "Client.Dashboard.Teams.errorInvitationExpired" as const },
  { locale, code: "FORBIDDEN", status: 403, reason: "Client.Dashboard.Teams.errorInvitationWrongEmail" as const },
  { locale, code: "ERROR", status: 500, reason: "Client.Dashboard.Teams.errorInvitationExpired" as const },
]))("native $code refusal retains HTTP $status and localized $locale feedback", async ({ locale, code, status, reason }) => {
  const refusal = new ActionError(code, { key: reason });
  Object.assign(refusal, { privateSecret: "private-refusal-metadata" });
  const { client, responses, providers } = setup({ refusal, pathname: localizedPathname({ pathname: "/", locale }) });
  const action = createBrowserHttpAction({ call: client.refuse });
  const result = await action({ token: "private-invitation-token" });
  const message = await translateMessage({ locale, key: reason });
  expect(result).toStrictEqual({ serverError: { code, message, reason, requestId: expect.any(String), phase: "procedure" } });
  expect(responses).toHaveLength(1);
  expect(providers).toHaveBeenCalledTimes(1);
  const response = responses[0];
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toContain("application/problem+json");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ status, code, reason, message, detail: resolveKeyedProblemDetail({ messageKey: reason }) });
  expect(body).not.toHaveProperty("cause");
  expect(body).not.toHaveProperty("stack");
  expect(JSON.stringify({ body, result })).not.toMatch(/private-invitation-token|private-refusal-metadata|privateSecret/);
  expect(getScopedCookieSessionReader()).toBeUndefined();
  expect(hasRequestTransport()).toBe(false);
});

test("an admission body I/O fault stays 500 at body, correlated through wire and Action feedback", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, responses, providers } = setup();
  const failure = new TypeError("native request ownership failed");
  vi.spyOn(Request.prototype, "clone").mockImplementationOnce(() => { throw failure; });
  const result = await createBrowserHttpAction({ call: client.failOutput })();
  expect(result.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "body" });
  const problem = browserProblemSchema.parse(await responses[0].json());
  expect(problem.requestId).toBe(result.serverError?.requestId);
  expect(responses[0].headers.get("x-request-id")).toBe(problem.requestId);
  expect(providers).not.toHaveBeenCalled();
  expect(log.mock.calls.filter(([event]) => event === "app.invocation.fault")).toHaveLength(1);
  expect(JSON.stringify(log.mock.calls)).toContain("browser-rpc-routes.test.ts");
  expect(JSON.stringify(result)).not.toContain("native request ownership failed");
});

test("provider failure and native output failure retain different owning phases", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, responses, providers } = setup();
  providers.mockImplementationOnce(() => { throw new Error("provider unavailable"); });
  const provider = await createBrowserHttpAction({ call: client.failOutput })();
  const output = await createBrowserHttpAction({ call: client.failOutput })();
  expect(provider.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "provider" });
  expect(output.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "output" });
  expect(provider.serverError?.requestId).not.toBe(output.serverError?.requestId);
  expect(responses).toHaveLength(2);
});

test("native decoding I/O and unexpected procedure failures remain faults rather than input refusals", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, providers } = setup({ refusal: new SyntaxError("procedure syntax failure") });
  const readFailure = new TypeError("original native read failed");
  vi.spyOn(Request.prototype, "text").mockRejectedValueOnce(readFailure);
  const decoding = await createBrowserHttpAction({ call: client.failOutput })();
  expect(decoding.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "decode" });
  expect(providers).toHaveBeenCalledOnce();
  const procedure = await createBrowserHttpAction({ call: client.refuse })({ token: "private-input" });
  expect(procedure.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "procedure" });
  const records = log.mock.calls.filter(([event]) => event === "app.invocation.fault");
  expect(records).toHaveLength(2);
  expect(JSON.stringify(records)).toContain("browser-rpc-routes.test.ts");
  expect(JSON.stringify(records)).not.toContain("private-input");
});

test.each([undefined, false] as const)("identity faults and anonymous refusals retain admission before providers with browserAction=%s", async (browserAction) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, readCookieSession, providers } = setup({ browserAction });
  readCookieSession.mockRejectedValueOnce(new Error("identity storage failed"));
  const failed = await createBrowserHttpAction({ call: client.identity })();
  expect(failed.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", phase: "identity" });
  log.mockClear();
  const refused = await createBrowserHttpAction({ call: client.identity })();
  expect(refused.serverError).toMatchObject({ code: "NOT_AUTHORIZED", phase: "identity" });
  expect(providers).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});
