import { implement } from "@orpc/server";
import { Hono, type Context } from "hono";
import { beforeEach, expect, test, vi } from "vitest";

import type { ApiEnv, ApiGatewayOptions } from "@xsaas/saas-server/runtime/http/types.ts";
import { ADMIN_API_BASE_PATH, API_BASE_PATH, API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { browserHttpRoutes } from "@xsaas/app/generated/http/ingress.ts";

const { authenticatedLimit, anonymousLimit } = vi.hoisted(() => ({
  authenticatedLimit: vi.fn((_c: unknown, next: () => Promise<void>) => next()),
  anonymousLimit: vi.fn(async () => null),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn(async () => null) }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: authenticatedLimit, enforceAnonRateLimit: anonymousLimit }));
vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  recordSpanException: vi.fn(),
  withSpan: ({ run }: { run: (span: unknown) => unknown }) => run({
    isTraced: false, setAttribute: vi.fn(), setAttributes: vi.fn(),
  }),
}));

const { createApiGateway } = await import("./gateway");
const { createContractRoutes } = await import("./runtime/contracts/contract-routes");
const { createApiAuth } = await import("./middleware/auth");
const { problemJsonErrorHandler } = await import("./middleware/problem-json");
const { createApiOperation } = await import("./runtime/operation");
const { operationMiddleware } = await import("@xsaas/saas-server/runtime/operation/operation.ts");

beforeEach(() => {
  vi.clearAllMocks();
});

test("native mount delegates once and dispatches the same API with a new Context and untouched body", async () => {
  const fixture = createFixture();
  const request = writeRequest({ path: "/protected", name: "  one  " });
  const response = await fixture.gateway.fetch(request, {}, executionContext());

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ name: "one", marker: "fixture" });
  expect(fixture.authenticateBearer).toHaveBeenCalledOnce();
  expect(fixture.resolveBearerPrincipal).toHaveBeenCalledExactlyOnceWith(fixture.props);
  expect(fixture.createContext).toHaveBeenCalledOnce();
  expect(fixture.createContext.mock.calls[0][0].get("authenticateBearer")).toBeUndefined();
  expect(fixture.nativeOperations[0]).toBe(fixture.createContext.mock.calls[0][0].get("operationContext"));
  expect(fixture.nativeOperations[0]).toBeDefined();
  expect(fixture.handler).toHaveBeenCalledOnce();
  expect(fixture.transform).toHaveBeenCalledOnce();
  expect(authenticatedLimit).toHaveBeenCalledOnce();
  expect(anonymousLimit).not.toHaveBeenCalled();
});

test("successful independent requests get opaque response ids without fault logging or a body read", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const fixture = createFixture();
    const route = browserRoute("rpc");
    const requests = [ingressRequest(route), ingressRequest(route)];
    const responses = await Promise.all(requests.map(async (request) => fixture.gateway.fetch(request, {} as Env, executionContext())));
    const ids = responses.map((response) => response.headers.get("x-request-id"));
    expect(ids.every((id) => id && /^[\w-]+$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(2);
    expect(responses.every((response) => response.headers.get("server-timing")?.includes("app_module;dur="))).toBe(true);
    expect(requests.every((request) => !request.bodyUsed)).toBe(true);
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

test("anonymous operations ignore invalid bearer headers and retain native validation", async () => {
  const fixture = createFixture();
  const response = await fixture.gateway.fetch(writeRequest({ path: "/anonymous", name: "  public  " }), {}, executionContext());

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ name: "public", marker: "fixture" });
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
  expect(fixture.resolveBearerPrincipal).not.toHaveBeenCalled();
  expect(authenticatedLimit).not.toHaveBeenCalled();
  expect(fixture.transform).toHaveBeenCalledOnce();

  const invalid = await fixture.gateway.fetch(new Request(`https://example.test${API_V1_BASE_PATH}/anonymous`, {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  }), {}, executionContext());
  expect(invalid.status).toBe(400);
  expect(fixture.handler).toHaveBeenCalledOnce();
});

test("provider refusals return without parsing, acquiring context or charging authenticated quota", async () => {
  const fixture = createFixture();
  const refusal = new Response("denied", { status: 401, headers: { "www-authenticate": "Bearer" } });
  fixture.authenticateBearer.mockResolvedValueOnce(refusal);
  const request = writeRequest({ path: "/protected", name: "one" });
  const response = await fixture.gateway.fetch(request, {}, executionContext());

  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toBe("Bearer");
  expect(await response.text()).toBe("denied");
  expect(request.bodyUsed).toBe(false);
  expect(fixture.resolveBearerPrincipal).not.toHaveBeenCalled();
  expect(fixture.createContext).not.toHaveBeenCalled();
  expect(fixture.transform).not.toHaveBeenCalled();
  expect(fixture.handler).not.toHaveBeenCalled();
  expect(authenticatedLimit).not.toHaveBeenCalled();
});

test("admitted bearer scope refusals precede context acquisition and malformed input", async () => {
  const fixture = createFixture({ scopes: [] });
  const request = new Request(`https://example.test${API_V1_BASE_PATH}/protected`, {
    method: "POST", headers: { "content-type": "application/json" }, body: "malformed",
  });
  const response = await fixture.gateway.fetch(request, {}, executionContext());

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
  expect(request.bodyUsed).toBe(false);
  expect(fixture.authenticateBearer).toHaveBeenCalledOnce();
  expect(fixture.createContext).not.toHaveBeenCalled();
  expect(fixture.handler).not.toHaveBeenCalled();
});

test("concurrent dispatches keep their own Request, execution context and procedure input", async () => {
  const fixture = createFixture();
  const responses = await Promise.all(["first", "second"].map(async (name) =>
    fixture.gateway.fetch(writeRequest({ path: "/protected", name }), {}, executionContext())));

  expect(await Promise.all(responses.map((response) => response.json()))).toEqual([
    { name: "first", marker: "fixture" }, { name: "second", marker: "fixture" },
  ]);
  expect(fixture.authenticateBearer).toHaveBeenCalledTimes(2);
  expect(fixture.handler).toHaveBeenCalledTimes(2);
  expect(fixture.authenticateBearer.mock.calls[0][0].ctx).not.toBe(fixture.authenticateBearer.mock.calls[1][0].ctx);
  expect(fixture.nativeOperations).toHaveLength(2);
  expect(fixture.nativeOperations[0]).not.toBe(fixture.nativeOperations[1]);
});

test("CORS preflight and unknown paths do not enter authentication", async () => {
  const fixture = createFixture();
  const preflight = await fixture.gateway.request(`${API_V1_BASE_PATH}/protected`, {
    method: "OPTIONS", headers: { origin: "https://client.test", "access-control-request-method": "POST" },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  expect((await fixture.gateway.request(`${API_V1_BASE_PATH}/missing`)).status).toBe(404);
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
});

test("protocol callbacks retain original requests and decoded resource paths", async () => {
  const fixture = createFixture();
  for (const { path, callback } of [
    { path: "/auth/sign-in/email", callback: fixture.callbacks.handleAuthentication },
    { path: "/stripe/webhook", callback: fixture.callbacks.postStripeWebhook },
  ]) {
    const request = new Request(`https://example.test${API_BASE_PATH}${path}`, { method: "POST" });
    expect((await fixture.gateway.fetch(request)).status).toBe(202);
    expect(callback).toHaveBeenCalledExactlyOnceWith(request);
  }
  const image = new Request(`https://example.test${API_BASE_PATH}/cms-images/folder%20name/a.png`);
  expect((await fixture.gateway.fetch(image)).status).toBe(202);
  expect(fixture.callbacks.getCmsImage).toHaveBeenCalledExactlyOnceWith({ request: image, path: "folder name/a.png" });
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
});

test("private generated ingress loads its injected graph only on demand and retries after failure", async () => {
  const fixture = createFixture();
  const env = {} as Env;
  const ctx = executionContext();
  const browserFetch = vi.spyOn(fixture.browserApi, "fetch");
  expect(fixture.loadBrowserApi).not.toHaveBeenCalled();
  fixture.loadBrowserApi.mockRejectedValueOnce(new Error("temporary private graph failure"));
  expect((await fixture.gateway.fetch(new Request(`https://example.test${API_BASE_PATH}/get-session`), env, ctx)).status).toBe(500);
  expect(browserFetch).not.toHaveBeenCalled();
  for (const path of ["/get-session", "/public-config"]) {
    const request = new Request(`https://example.test${API_BASE_PATH}${path}`, { headers: { cookie: "session=private" } });
    const response = await fixture.gateway.fetch(request, env, ctx);
    expect(await response.text()).toBe("private");
    const [forwarded, forwardedEnv, forwardedContext] = browserFetch.mock.lastCall!;
    expect(forwarded).toBe(request);
    expect(forwardedEnv).toBe(env);
    expect(forwardedContext).toBe(ctx);
  }
  expect(browserFetch).toHaveBeenCalledTimes(2);
  expect(fixture.loadBrowserApi).toHaveBeenCalledTimes(2);
  expect(fixture.loadBrowserRpcApi).not.toHaveBeenCalled();
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
});

test.each(["http", "rpc"] as const)("%s graph failures retry independently without reacquiring the other transport", async (transport) => {
  const fixture = createFixture();
  const route = browserRoute(transport);
  const otherRoute = browserRoute(transport === "http" ? "rpc" : "http");
  const loader = transport === "http" ? fixture.loadBrowserApi : fixture.loadBrowserRpcApi;
  const otherLoader = transport === "http" ? fixture.loadBrowserRpcApi : fixture.loadBrowserApi;
  const api = transport === "http" ? fixture.browserApi : fixture.browserRpcApi;
  const fetch = vi.spyOn(api, "fetch");
  expect((await fixture.gateway.fetch(ingressRequest(otherRoute), {} as Env, executionContext())).status).toBe(200);
  loader.mockRejectedValueOnce(new Error("temporary graph acquisition failure"));

  expect((await fixture.gateway.fetch(ingressRequest(route), {} as Env, executionContext())).status).toBe(500);
  expect(fetch).not.toHaveBeenCalled();
  expect((await fixture.gateway.fetch(ingressRequest(otherRoute), {} as Env, executionContext())).status).toBe(200);
  expect(otherLoader).toHaveBeenCalledOnce();
  expect((await fixture.gateway.fetch(ingressRequest(route), {} as Env, executionContext())).status).toBe(200);
  expect((await fixture.gateway.fetch(ingressRequest(route), {} as Env, executionContext())).status).toBe(200);
  expect(loader).toHaveBeenCalledTimes(2);
  expect(otherLoader).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
});

test.each(["http", "rpc"] as const)("concurrent %s ingress shares graph acquisition but preserves invocation arguments", async (transport) => {
  const fixture = createFixture();
  const route = browserRoute(transport);
  const loader = transport === "http" ? fixture.loadBrowserApi : fixture.loadBrowserRpcApi;
  const otherLoader = transport === "http" ? fixture.loadBrowserRpcApi : fixture.loadBrowserApi;
  const api = transport === "http" ? fixture.browserApi : fixture.browserRpcApi;
  const fetch = vi.spyOn(api, "fetch");
  const calls = [0, 1].map(() => ({ request: ingressRequest(route), env: {} as Env, ctx: executionContext() }));

  const responses = await Promise.all(calls.map(async ({ request, env, ctx }) => fixture.gateway.fetch(request, env, ctx)));

  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  expect(loader).toHaveBeenCalledOnce();
  expect(otherLoader).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const { request, env, ctx } of calls) {
    const forwarded = fetch.mock.calls.find(([source]) => source === request);
    expect(forwarded?.[0]).toBe(request);
    expect(forwarded?.[1]).toBe(env);
    expect(forwarded?.[2]).toBe(ctx);
    expect(request.bodyUsed).toBe(false);
  }
  expect(calls[0].request).not.toBe(calls[1].request);
  expect(calls[0].ctx).not.toBe(calls[1].ctx);
});

test("private ingress retains exact methods and paths without acquiring a graph for misses", async () => {
  const fixture = createFixture();
  const http = browserRoute("http");
  const rpc = browserRoute("rpc");
  for (const { path, method } of [http, rpc]) {
    const wrongMethod = method === "POST" ? "GET" : "POST";
    for (const request of [
      new Request(`https://example.test${path}/not-an-operation`, { method }),
      new Request(`https://example.test${path}`, { method: wrongMethod }),
    ]) {
      const response = await fixture.gateway.fetch(request, {} as Env, executionContext());
      expect(response.status).toBe(404);
    }
  }
  expect((await fixture.gateway.request(`${API_BASE_PATH}/not-an-operation`, {}, {} as Env, executionContext())).status).toBe(404);
  expect(fixture.loadBrowserApi).not.toHaveBeenCalled();
  expect(fixture.loadBrowserRpcApi).not.toHaveBeenCalled();
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();

  expect((await fixture.gateway.fetch(new Request(`https://example.test${http.path}?query=unchanged`, { method: http.method }), {} as Env, executionContext())).status).toBe(200);
  const head = await fixture.gateway.fetch(new Request(`https://example.test${http.path}`, { method: "HEAD" }), {} as Env, executionContext());
  expect(head.status).toBe(200);
  expect(await head.text()).toBe("");
  expect(fixture.loadBrowserApi).toHaveBeenCalledOnce();
  expect(fixture.loadBrowserRpcApi).not.toHaveBeenCalled();
});

test("the admin prefix delegates independently of the mounted public API", async () => {
  const fixture = createFixture();
  fixture.authenticateBearer.mockResolvedValueOnce(new Response("admin", { status: 202 }));
  const request = new Request(`https://example.test${ADMIN_API_BASE_PATH}/users`);
  const ctx = executionContext();
  const env = {} as Env;
  const response = await fixture.gateway.fetch(request, env, ctx);

  expect(await response.text()).toBe("admin");
  expect(fixture.authenticateBearer).toHaveBeenCalledExactlyOnceWith({ request, env, ctx });
  expect(fixture.handler).not.toHaveBeenCalled();
});

test.each(["/stripe/webhook", "/auth/stripe/webhook"])("%s selects only the shared signed webhook callback", async (path) => {
  const fixture = createFixture();
  const payload = '  {"signed":"raw bytes"}\n';
  const request = new Request(`https://example.test${API_BASE_PATH}${path}`, {
    method: "POST", headers: { "stripe-signature": "signature_header" }, body: payload,
  });
  fixture.callbacks.postStripeWebhook.mockImplementationOnce(async (source) => {
    expect(source).toBe(request);
    expect(source.headers.get("stripe-signature")).toBe("signature_header");
    expect(await source.text()).toBe(payload);
    return new Response("signed ingress", { status: 202 });
  });
  const response = await fixture.gateway.fetch(request);
  expect(response.status).toBe(202);
  expect(fixture.callbacks.postStripeWebhook).toHaveBeenCalledExactlyOnceWith(request);
  expect(fixture.callbacks.handleAuthentication).not.toHaveBeenCalled();
  expect(fixture.authenticateBearer).not.toHaveBeenCalled();
});

function createFixture({ scopes = ["teams:write"] }: { scopes?: string[] } = {}) {
  const props = { credentialKind: "api-key" };
  const principal = { kind: "api-key", keyId: "key", userId: "user", scopes, audience: { type: "personal" } } as ApiPrincipal;
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>().mockResolvedValue(principal);
  const authenticate = createApiAuth({
    resolveBearerPrincipal,
    getApiKeyPrincipal: vi.fn(async () => null),
    revalidateApiKeyPrincipal: vi.fn(async (value: ApiPrincipal) => value),
  });
  const operation = createApiOperation({ authenticate, readCookieSession: async () => null, isLiveAdmin: async () => false, createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }) });
  const transform = vi.fn((value: string) => value.trim());
  const input = z.object({ body: z.object({ name: z.string().min(1).max(100).transform(transform) }) });
  const output = z.object({ name: z.string(), marker: z.string() });
  const bearer = publicOperation({ serverAction: false, operationId: "gatewayProtected", method: "POST", path: "/protected", scope: "teams:write", audience: "any", successStatus: 201, input, output });
  const anonymous = publicOperation({ serverAction: false, operationId: "gatewayAnonymous", method: "POST", path: "/anonymous", auth: "none", successStatus: 201, input, output });
  const handler = vi.fn((value: { name: string; marker: string }) => value);
  const nativeOperations: OperationContext[] = [];
  const router = {
    protected: implement(bearer).$context<{ marker: string; operation: OperationContext }>().use(operationMiddleware).handler(({ input: value, context }) => {
      nativeOperations.push(context.operation);
      return handler({ ...value.body, marker: context.marker });
    }),
    anonymous: implement(anonymous).$context<{ marker: string; operation: OperationContext }>().use(operationMiddleware).handler(({ input: value, context }) => {
      nativeOperations.push(context.operation);
      return handler({ ...value.body, marker: context.marker });
    }),
  };
  const createContext = vi.fn((__c: Context<ApiEnv>) => ({ marker: "fixture" }));
  const publicApi = new Hono<ApiEnv>().basePath(API_V1_BASE_PATH);
  publicApi.onError(problemJsonErrorHandler);
  publicApi.route("/", createContractRoutes({ router, basePath: API_V1_BASE_PATH, guard: operation, createContext }));
  const authenticateBearer = vi.fn<ApiGatewayOptions["authenticateBearer"]>(async ({ request, env, ctx }) => {
    expect(request.bodyUsed).toBe(false);
    ctx.props = props;
    return publicApi.fetch(request, env, ctx);
  });
  const callbacks = {
    handleAuthentication: vi.fn(async (__request: Request) => new Response("native-auth", { status: 202 })),
    getCmsImage: vi.fn(async (__input: { request: Request; path: string }) => new Response("image", { status: 202 })),
    postStripeWebhook: vi.fn(async (__request: Request) => new Response("webhook", { status: 202 })),
  };
  const browserApi = new Hono<ApiEnv>();
  const browserRpcApi = new Hono<ApiEnv>();
  for (const { method, path, transport } of browserHttpRoutes) {
    const api = transport === "rpc" ? browserRpcApi : browserApi;
    api.on(method, path, (c) => c.text(transport === "rpc" ? "rpc" : "private"));
  }
  const loadBrowserApi = vi.fn(async () => browserApi);
  const loadBrowserRpcApi = vi.fn(async () => browserRpcApi);
  const gateway = createApiGateway({ publicApi, loadBrowserApi, loadBrowserRpcApi, authenticateBearer, ...callbacks });
  return { gateway, publicApi, browserApi, browserRpcApi, loadBrowserApi, loadBrowserRpcApi, authenticateBearer, resolveBearerPrincipal, props, createContext, handler, transform, callbacks, nativeOperations };
}

function browserRoute(transport: "http" | "rpc") {
  const route = browserHttpRoutes.find((entry) => entry.transport === transport && entry.method === (transport === "http" ? "GET" : "POST") && !entry.path.includes(":"));
  if (!route) {
    throw new Error(`The selected application must declare a static ${transport} route for gateway coverage.`);
  }
  return route;
}

function ingressRequest(route: { method: string; path: string }): Request {
  return new Request(`https://example.test${route.path}`, { method: route.method });
}

function writeRequest({ path, name }: { path: string; name: string }) {
  return new Request(`https://example.test${API_V1_BASE_PATH}${path}`, {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer invalid" }, body: JSON.stringify({ name }),
  });
}

function executionContext() {
  return { props: {}, waitUntil: vi.fn(), passThroughOnException: vi.fn() };
}
