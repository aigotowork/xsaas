import { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";

import type { ApiEnv, ApiGatewayOptions } from "@xsaas/saas-server/runtime/http/types.ts";
import { createHttpApplication } from "../http";

const adapters = vi.hoisted(() => ({
  gateway: vi.fn<(options: ApiGatewayOptions) => Hono<ApiEnv>>(),
  auth: vi.fn(), authHandler: vi.fn(), browserRoutes: vi.fn(), browserRpcRoutes: vi.fn(), browserGuard: vi.fn(),
  dependencies: vi.fn(), providers: {}, rpcProviders: {}, image: vi.fn(), imageReader: vi.fn(),
  httpRouteEvaluation: vi.fn(), rpcRouteEvaluation: vi.fn(), httpContextEvaluation: vi.fn(), rpcContextEvaluation: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/gateway.ts", () => ({ createApiGateway: adapters.gateway }));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: adapters.auth }));
vi.mock("../http-operation", () => ({ createApplicationHttpOperationDependencies: adapters.dependencies }));
vi.mock("@xsaas/saas-server/runtime/http/runtime/browser-operation.ts", () => ({ createBrowserHttpOperation: adapters.browserGuard }));
vi.mock("@xsaas/saas-server/runtime/http/resources/cms-images.ts", () => ({ GET: adapters.image }));
vi.mock("../cms/media/images", () => ({ createApplicationCmsImageReader: adapters.imageReader }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.doMock("@xsaas/app/generated/http/browser-routes.ts", () => {
    adapters.httpRouteEvaluation();
    return { createBrowserContractRoutes: adapters.browserRoutes };
  });
  vi.doMock("@xsaas/app/generated/http/browser-rpc-routes.ts", () => {
    adapters.rpcRouteEvaluation();
    return { createBrowserRpcContractRoutes: adapters.browserRpcRoutes };
  });
  vi.doMock("@xsaas/app/generated/composition/generated-browser-context.ts", () => {
    adapters.httpContextEvaluation();
    return { browserHttpContextProviders: adapters.providers };
  });
  vi.doMock("@xsaas/app/generated/composition/generated-browser-rpc-context.ts", () => {
    adapters.rpcContextEvaluation();
    return { browserRpcContextProviders: adapters.rpcProviders };
  });
  adapters.gateway.mockImplementation(() => new Hono<ApiEnv>());
  adapters.auth.mockReturnValue({ handler: adapters.authHandler });
  adapters.authHandler.mockImplementation(async () => new Response("native"));
  adapters.browserRoutes.mockImplementation(() => new Hono<ApiEnv>());
  adapters.browserRpcRoutes.mockImplementation(() => new Hono<ApiEnv>());
});

test("composition keeps the supplied public graph and acquires no request or private capabilities", () => {
  const publicApi = new Hono<ApiEnv>();
  const authenticateBearer = vi.fn<ApiGatewayOptions["authenticateBearer"]>();
  createHttpApplication({ publicApi, authenticateBearer });
  expect(adapters.gateway).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ publicApi, authenticateBearer }));
  expect(adapters.auth).not.toHaveBeenCalled();
  expect(adapters.dependencies).not.toHaveBeenCalled();
  expect(adapters.browserRoutes).not.toHaveBeenCalled();
  expect(adapters.browserRpcRoutes).not.toHaveBeenCalled();
  expect(adapters.imageReader).not.toHaveBeenCalled();
  for (const evaluation of [adapters.httpRouteEvaluation, adapters.rpcRouteEvaluation, adapters.httpContextEvaluation, adapters.rpcContextEvaluation]) {
    expect(evaluation).not.toHaveBeenCalled();
  }
});

test("native authentication receives each invocation's original Request", async () => {
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const callbacks = adapters.gateway.mock.calls[0][0];
  const first = new Request("https://example.test/api/auth/get-session");
  const second = new Request("https://example.test/api/auth/get-session");
  await callbacks.handleAuthentication(first);
  await callbacks.handleAuthentication(second);
  expect(adapters.auth).toHaveBeenCalledTimes(2);
  expect(adapters.authHandler).toHaveBeenNthCalledWith(1, first);
  expect(adapters.authHandler).toHaveBeenNthCalledWith(2, second);
});

test("private HTTP receives typed providers and an explicitly built guard only when loaded", async () => {
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const dependencies = { readCookieSession: vi.fn(), isLiveAdmin: vi.fn(), createAnalyticsAttribution: vi.fn() };
  const guard = vi.fn();
  adapters.dependencies.mockReturnValue(dependencies);
  adapters.browserGuard.mockReturnValue(guard);
  await adapters.gateway.mock.calls[0][0].loadBrowserApi();
  expect(adapters.browserGuard).toHaveBeenCalledExactlyOnceWith(dependencies);
  expect(adapters.browserRoutes).toHaveBeenCalledExactlyOnceWith({ guard, providers: adapters.providers });
  expect(adapters.browserRpcRoutes).not.toHaveBeenCalled();
});

test("private RPC receives its own typed providers and the same native guard constructor", async () => {
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const dependencies = { readCookieSession: vi.fn(), isLiveAdmin: vi.fn(), createAnalyticsAttribution: vi.fn() };
  const guard = vi.fn();
  adapters.dependencies.mockReturnValue(dependencies);
  adapters.browserGuard.mockReturnValue(guard);
  await adapters.gateway.mock.calls[0][0].loadBrowserRpcApi();
  expect(adapters.browserGuard).toHaveBeenCalledExactlyOnceWith(dependencies);
  expect(adapters.browserRpcRoutes).toHaveBeenCalledExactlyOnceWith({ guard, providers: adapters.rpcProviders });
  expect(adapters.browserRoutes).not.toHaveBeenCalled();
});

test("separate browser graphs mount only their existing HTTP or cookie RPC routes", async () => {
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  adapters.browserRoutes.mockImplementation(() => new Hono<ApiEnv>().get("/api/browser/bootstrap", (c) => c.text("bootstrap")));
  adapters.browserRpcRoutes.mockImplementation(() => new Hono<ApiEnv>().post("/api/browser/operations/nativeOperation", (c) => c.text("rpc")));
  const browser = await adapters.gateway.mock.calls[0][0].loadBrowserApi();
  const rpc = await adapters.gateway.mock.calls[0][0].loadBrowserRpcApi();
  expect(await (await browser.request("https://example.test/api/browser/bootstrap")).text()).toBe("bootstrap");
  expect(await (await rpc.request("https://example.test/api/browser/operations/nativeOperation", { method: "POST" })).text()).toBe("rpc");
  expect((await browser.request("https://example.test/api/browser/operations/nativeOperation", { method: "POST" })).status).toBe(404);
  expect((await rpc.request("https://example.test/api/browser/bootstrap")).status).toBe(404);
});

test.each(["http", "rpc"] as const)("%s graph neither evaluates the opposite route nor its context module", async (transport) => {
  const oppositeRoute = transport === "http" ? adapters.rpcRouteEvaluation : adapters.httpRouteEvaluation;
  const oppositeContext = transport === "http" ? adapters.rpcContextEvaluation : adapters.httpContextEvaluation;
  oppositeRoute.mockImplementation(() => {
    throw new Error("opposite route evaluated");
  });
  oppositeContext.mockImplementation(() => {
    throw new Error("opposite context evaluated");
  });
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const callbacks = adapters.gateway.mock.calls[0][0];
  const graph = await (transport === "http" ? callbacks.loadBrowserApi() : callbacks.loadBrowserRpcApi());
  expect(graph).toBeInstanceOf(Hono);
  expect(oppositeRoute).not.toHaveBeenCalled();
  expect(oppositeContext).not.toHaveBeenCalled();
  expect(transport === "http" ? adapters.httpRouteEvaluation : adapters.rpcRouteEvaluation).toHaveBeenCalledOnce();
  expect(transport === "http" ? adapters.httpContextEvaluation : adapters.rpcContextEvaluation).toHaveBeenCalledOnce();
});

test.each(["http", "rpc"] as const)("%s module evaluation failures retain their cause and do not prevent the opposite graph", async (transport) => {
  const failure = new Error(`${transport} context evaluation failed`);
  const selectedContext = transport === "http" ? adapters.httpContextEvaluation : adapters.rpcContextEvaluation;
  selectedContext.mockImplementation(() => {
    throw failure;
  });
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const callbacks = adapters.gateway.mock.calls[0][0];
  const loadSelected = transport === "http" ? callbacks.loadBrowserApi : callbacks.loadBrowserRpcApi;
  const loadOpposite = transport === "http" ? callbacks.loadBrowserRpcApi : callbacks.loadBrowserApi;
  // Vitest annotates a mock-factory evaluation error and preserves the original failure as its cause.
  await expect(loadSelected()).rejects.toMatchObject({ cause: failure });
  expect(adapters.dependencies).not.toHaveBeenCalled();
  await expect(loadOpposite()).resolves.toBeInstanceOf(Hono);
  expect(adapters.dependencies).toHaveBeenCalledOnce();
});

test.each(["http", "rpc"] as const)("%s route construction preserves its original failure", async (transport) => {
  const failure = new Error(`${transport} route construction failed`);
  const selectedRoutes = transport === "http" ? adapters.browserRoutes : adapters.browserRpcRoutes;
  selectedRoutes.mockImplementation(() => {
    throw failure;
  });
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const callbacks = adapters.gateway.mock.calls[0][0];
  await expect(transport === "http" ? callbacks.loadBrowserApi() : callbacks.loadBrowserRpcApi()).rejects.toBe(failure);
  await expect(transport === "http" ? callbacks.loadBrowserRpcApi() : callbacks.loadBrowserApi()).resolves.toBeInstanceOf(Hono);
});

test("binary resources receive the native reader factory without acquiring it in composition", async () => {
  createHttpApplication({ publicApi: new Hono<ApiEnv>(), authenticateBearer: vi.fn() });
  const request = new Request("https://example.test/api/cms-images/path");
  await adapters.gateway.mock.calls[0][0].getCmsImage({ request, path: "path" });
  expect(adapters.image).toHaveBeenCalledExactlyOnceWith({ request, path: "path", createImageReader: adapters.imageReader });
  expect(adapters.imageReader).not.toHaveBeenCalled();
});
