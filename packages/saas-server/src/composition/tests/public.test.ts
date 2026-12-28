import { Hono, type MiddlewareHandler } from "hono";
import { beforeEach, expect, test, vi } from "vitest";

import type { ApiDependencies } from "@xsaas/saas-server/runtime/http/index.ts";
import type { ApiAuthDependencies } from "@xsaas/saas-server/runtime/http/middleware/auth.ts";
import type { ApiApp, ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import type { createMcpApiHandler } from "@xsaas/saas-server/runtime/mcp/index.ts";
import { createPublicApplication } from "../public";

const factories = vi.hoisted(() => ({
  api: vi.fn<(dependencies: ApiDependencies) => ApiApp>(),
  auth: vi.fn<(dependencies: ApiAuthDependencies) => MiddlewareHandler<ApiEnv>>(),
  bearer: vi.fn<() => BearerPrincipalResolver>(),
  sessionIdentity: vi.fn(),
  getApiKeyPrincipal: vi.fn<typeof import("@xsaas/saas-server/composition/identity/api-key-principal.ts")["getApiKeyPrincipal"]>(),
  revalidateApiKeyPrincipal: vi.fn<typeof import("@xsaas/saas-server/composition/identity/api-key-principal.ts")["revalidateApiKeyPrincipal"]>(),
  teams: vi.fn(), accounts: vi.fn(), recovery: vi.fn(), apiKeys: vi.fn(), billing: vi.fn(), billingTeams: vi.fn(), promotion: vi.fn(),
  analytics: vi.fn(),
  mcp: vi.fn<typeof createMcpApiHandler>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/index.ts", () => ({ createApiApp: factories.api }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/auth.ts", () => ({ createApiAuth: factories.auth }));
vi.mock("../identity/session", () => ({ createApplicationSessionIdentityReader: factories.sessionIdentity }));
vi.mock("../identity/oauth-bearer", () => ({ createApplicationBearerPrincipalResolver: factories.bearer }));
vi.mock("@xsaas/saas-server/composition/identity/api-key-principal.ts", () => ({
  getApiKeyPrincipal: factories.getApiKeyPrincipal,
  revalidateApiKeyPrincipal: factories.revalidateApiKeyPrincipal,
}));
vi.mock("@xsaas/app/generated/composition/generated-public-context.ts", () => ({ publicContextProviders: {
  teams: factories.teams, account: factories.accounts, recovery: factories.recovery, keys: factories.apiKeys,
  billing: factories.billing, billingTeams: factories.billingTeams, promotion: factories.promotion,
} }));
vi.mock("../analytics/index", () => ({ createApplicationAnalytics: factories.analytics }));
vi.mock("../http-operation", () => ({ createApplicationHttpOperationDependencies: () => ({
  readCookieSession: vi.fn(), isLiveAdmin: vi.fn(),
  createAnalyticsAttribution: () => factories.analytics().request.readAccountWorkspaceAttribution,
}) }));
vi.mock("../identity/index", () => ({ createApplicationAccountService: factories.accounts, createApplicationAccountRecovery: factories.recovery, createApplicationApiKeyService: factories.apiKeys }));
vi.mock("../billing/index", () => ({ createApplicationBillingService: factories.billing, createApplicationBillingTeamReader: factories.billingTeams }));
vi.mock("../promotion/customer", () => ({ createApplicationPromotionCustomerService: factories.promotion }));
vi.mock("@xsaas/saas-server/runtime/mcp/index.ts", () => ({ createMcpApiHandler: factories.mcp }));

beforeEach(() => {
  vi.resetAllMocks();
  factories.api.mockImplementation(() => new Hono<ApiEnv>());
  factories.auth.mockImplementation(() => async (_c, next) => {
    await next();
  });
  factories.bearer.mockImplementation(() => vi.fn<BearerPrincipalResolver>().mockResolvedValue(null));
  factories.mcp.mockImplementation(({ app }) => ({ fetch: async (request) => app.fetch(request) }));
});

test("independent public graphs select authentication without acquiring request capabilities", () => {
  const first = createPublicApplication();
  const second = createPublicApplication();

  expect(first.api).not.toBe(second.api);
  expect(factories.bearer).toHaveBeenCalledTimes(2);
  expect(factories.mcp).not.toHaveBeenCalled();
  for (const provider of [factories.teams, factories.accounts, factories.recovery, factories.apiKeys, factories.billing, factories.billingTeams, factories.promotion, factories.analytics]) {
    expect(provider).not.toHaveBeenCalled();
  }
  expect(factories.sessionIdentity).not.toHaveBeenCalled();
  expect(factories.getApiKeyPrincipal).not.toHaveBeenCalled();
  expect(factories.revalidateApiKeyPrincipal).not.toHaveBeenCalled();
  const resolvers = factories.auth.mock.calls.map(([dependencies]) => dependencies.resolveBearerPrincipal);
  expect(resolvers[0]).not.toBe(resolvers[1]);
  for (const [index, [dependencies]] of factories.api.mock.calls.entries()) {
    expect(dependencies.authenticate).toBe(factories.auth.mock.results[index].value);
    expect(resolvers[index]).not.toHaveBeenCalled();
    expect(factories.auth).toHaveBeenNthCalledWith(index + 1, {
      resolveBearerPrincipal: resolvers[index],
      getApiKeyPrincipal: expect.any(Function),
      revalidateApiKeyPrincipal: expect.any(Function),
    });
  }
});

test("each lazy MCP shares its API and resolver, including concurrent initialization", async () => {
  const firstApi = new Hono<ApiEnv>().get("/probe", (c) => c.text("first application"));
  const secondApi = new Hono<ApiEnv>().get("/probe", (c) => c.text("second application"));
  factories.api.mockReturnValueOnce(firstApi).mockReturnValueOnce(secondApi);
  const first = createPublicApplication();
  const second = createPublicApplication();
  const request = new Request("https://example.test/probe");
  const responses = await Promise.all([
    first.mcp.fetch(request, {} as Env, {} as ExecutionContext),
    first.mcp.fetch(request, {} as Env, {} as ExecutionContext),
  ]);

  expect(await Promise.all(responses.map((response) => response.text()))).toEqual(["first application", "first application"]);
  expect(factories.mcp).toHaveBeenCalledTimes(1);
  const other = await second.mcp.fetch(request, {} as Env, {} as ExecutionContext);
  expect(await other.text()).toBe("second application");
  expect(factories.mcp).toHaveBeenNthCalledWith(1, {
    app: firstApi,
    resolveBearerPrincipal: factories.auth.mock.calls[0][0].resolveBearerPrincipal,
  });
  expect(factories.mcp).toHaveBeenNthCalledWith(2, {
    app: secondApi,
    resolveBearerPrincipal: factories.auth.mock.calls[1][0].resolveBearerPrincipal,
  });
});

test("a failed MCP initialization can retry without rebuilding its API", async () => {
  const failure = new Error("mcp_initialization_failed");
  factories.mcp.mockImplementationOnce(() => {
    throw failure;
  });
  const app = createPublicApplication();
  const request = new Request("https://example.test/probe");

  await expect(app.mcp.fetch(request, {} as Env, {} as ExecutionContext)).rejects.toBe(failure);
  await expect(app.mcp.fetch(request, {} as Env, {} as ExecutionContext)).resolves.toBeInstanceOf(Response);
  expect(factories.api).toHaveBeenCalledTimes(1);
  expect(factories.mcp).toHaveBeenCalledTimes(2);
});

test("credential callbacks acquire only their invocation's narrow identity reader", async () => {
  createPublicApplication();
  const first = { getUserFromDB: vi.fn() };
  const second = { getUserFromDB: vi.fn() };
  factories.sessionIdentity.mockReturnValueOnce(first).mockReturnValueOnce(second);
  factories.getApiKeyPrincipal.mockResolvedValue(null);
  factories.revalidateApiKeyPrincipal.mockResolvedValue(null);
  const callbacks = factories.auth.mock.calls[0][0];
  await callbacks.getApiKeyPrincipal("native-key-secret");
  expect(factories.getApiKeyPrincipal).toHaveBeenCalledExactlyOnceWith({ secret: "native-key-secret", identity: first });
  const principal = { kind: "api-key" as const, keyId: "native-key", userId: "native-user", scopes: [],
    user: {} as import("@xsaas/saas-server/runtime/operation/principal.ts").ApiPrincipal["user"], teams: [], audience: { type: "personal" as const } };
  await callbacks.revalidateApiKeyPrincipal(principal);
  expect(factories.revalidateApiKeyPrincipal).toHaveBeenCalledExactlyOnceWith({ principal, identity: second });
  expect(factories.sessionIdentity).toHaveBeenCalledTimes(2);
});
