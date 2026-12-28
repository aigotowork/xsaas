/** @aiPurpose Verify application instance ownership, lazy service providers and shared MCP/API wiring. */
import { Hono, type MiddlewareHandler } from "hono";
import { beforeEach, expect, test, vi } from "vitest";
import type { AdminApiDependencies } from "@xsaas/saas-server/runtime/http/admin/index.ts";
import type { ApiAuthDependencies } from "@xsaas/saas-server/runtime/http/middleware/auth.ts";
import type { ApiApp, ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { NotificationAdministration } from "@xsaas/saas-server/modules/notifications/index.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import type { createAdminMcpApiHandler } from "@xsaas/saas-server/runtime/mcp/admin.ts";
import { createAdminApplication } from "../admin";

const factories = vi.hoisted(() => ({
  api: vi.fn<(dependencies: AdminApiDependencies) => ApiApp>(),
  auth: vi.fn<(dependencies: ApiAuthDependencies) => MiddlewareHandler<ApiEnv>>(),
  bearer: vi.fn<() => BearerPrincipalResolver>(),
  sessionIdentity: vi.fn(),
  getApiKeyPrincipal: vi.fn<typeof import("@xsaas/saas-server/composition/identity/api-key-principal.ts")["getApiKeyPrincipal"]>(),
  revalidateApiKeyPrincipal: vi.fn<typeof import("@xsaas/saas-server/composition/identity/api-key-principal.ts")["revalidateApiKeyPrincipal"]>(),
  notifications: vi.fn<AdminApiDependencies["providers"]["notifications"]>(),
  contacts: vi.fn<AdminApiDependencies["providers"]["feedback"]>(), analytics: vi.fn(),
  identity: vi.fn(),
  mcp: vi.fn<typeof createAdminMcpApiHandler>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/admin/index.ts", () => ({ createAdminApiApp: factories.api }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/auth.ts", () => ({ createApiAuth: factories.auth }));
vi.mock("../identity/session", () => ({ createApplicationSessionIdentityReader: factories.sessionIdentity }));
vi.mock("../identity/oauth-bearer", () => ({ createApplicationBearerPrincipalResolver: factories.bearer }));
vi.mock("@xsaas/saas-server/composition/identity/api-key-principal.ts", () => ({
  getApiKeyPrincipal: factories.getApiKeyPrincipal,
  revalidateApiKeyPrincipal: factories.revalidateApiKeyPrincipal,
}));
vi.mock("../analytics/index", () => ({ createApplicationAnalytics: factories.analytics }));
vi.mock("@xsaas/app/generated/composition/generated-admin-context.ts", () => ({ adminContextProviders: {
  notifications: factories.notifications, feedback: factories.contacts,
} }));
vi.mock("../identity/admin-identity", () => ({ createApplicationAdminIdentity: factories.identity }));
vi.mock("@xsaas/saas-server/runtime/mcp/admin.ts", () => ({ createAdminMcpApiHandler: factories.mcp }));

beforeEach(() => {
  vi.resetAllMocks();
  factories.api.mockImplementation(() => new Hono<ApiEnv>());
  factories.auth.mockImplementation(() => async (_c, next) => {
    await next();
  });
  factories.bearer.mockImplementation(() => vi.fn<BearerPrincipalResolver>().mockResolvedValue(null));
  factories.mcp.mockImplementation(({ app }) => ({ fetch: async (request) => app.fetch(request) }));
});

test("constructs independent API graphs without acquiring services or loading MCP", () => {
  const first = createAdminApplication();
  const second = createAdminApplication();
  expect(first.api).not.toBe(second.api);
  expect(factories.notifications).not.toHaveBeenCalled();
  expect(factories.contacts).not.toHaveBeenCalled();
  expect(factories.mcp).not.toHaveBeenCalled();
  expect(factories.bearer).toHaveBeenCalledTimes(2);
  const resolvers = factories.auth.mock.calls.map(([dependencies]) => dependencies.resolveBearerPrincipal);
  expect(resolvers[0]).not.toBe(resolvers[1]);
  for (const resolve of resolvers) {
    expect(resolve).not.toHaveBeenCalled();
  }
  expect(factories.sessionIdentity).not.toHaveBeenCalled();
  expect(factories.getApiKeyPrincipal).not.toHaveBeenCalled();
  expect(factories.revalidateApiKeyPrincipal).not.toHaveBeenCalled();
  for (const [index, [dependencies]] of factories.api.mock.calls.entries()) {
    expect(dependencies.authenticate).toBe(factories.auth.mock.results[index].value);
    expect(dependencies.providers.notifications).toBe(factories.notifications);
    expect(dependencies.providers.feedback).toBe(factories.contacts);
    expect(factories.auth).toHaveBeenNthCalledWith(index + 1, {
      resolveBearerPrincipal: resolvers[index],
      getApiKeyPrincipal: expect.any(Function),
      revalidateApiKeyPrincipal: expect.any(Function),
    });
  }
  expect(factories.api.mock.calls[0][0].providers).toBe(factories.api.mock.calls[1][0].providers);
  for (const provider of [factories.identity, factories.analytics]) {
    expect(provider).not.toHaveBeenCalled();
  }
});

test("the API receives the selected provider graph and forwards each invocation's operation", async () => {
  createAdminApplication();
  const first = administration();
  const second = administration();
  factories.notifications.mockReturnValueOnce({ notifications: first }).mockReturnValueOnce({ notifications: second });
  const dependencies = factories.api.mock.calls[0][0];
  const firstOperation = createOperationContext({ policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null });
  const secondOperation = createOperationContext({ policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null });
  expect(await dependencies.providers.notifications({ operation: firstOperation })).toEqual({ notifications: first });
  expect(await dependencies.providers.notifications({ operation: secondOperation })).toEqual({ notifications: second });
  expect(factories.notifications).toHaveBeenNthCalledWith(1, { operation: firstOperation });
  expect(factories.notifications).toHaveBeenNthCalledWith(2, { operation: secondOperation });
  expect(factories.notifications).toHaveBeenCalledTimes(2);
  expect(factories.contacts).not.toHaveBeenCalled();
  await dependencies.providers.feedback({ operation: firstOperation });
  expect(factories.contacts).toHaveBeenCalledTimes(1);
});

test("concurrent MCP requests initialize one handler using their own application's API", async () => {
  const firstApi = new Hono<ApiEnv>().get("/probe", (c) => c.text("first application"));
  const secondApi = new Hono<ApiEnv>().get("/probe", (c) => c.text("second application"));
  factories.api.mockReturnValueOnce(firstApi).mockReturnValueOnce(secondApi);
  const first = createAdminApplication();
  const second = createAdminApplication();
  const request = new Request("https://example.test/probe");
  const responses = await Promise.all([
    first.mcp.fetch(request, {} as Env, {} as ExecutionContext),
    first.mcp.fetch(request, {} as Env, {} as ExecutionContext),
  ]);
  expect(await Promise.all(responses.map((response) => response.text()))).toEqual(["first application", "first application"]);
  expect(factories.mcp).toHaveBeenCalledTimes(1);
  const other = await second.mcp.fetch(request, {} as Env, {} as ExecutionContext);
  expect(await other.text()).toBe("second application");
  expect(factories.mcp.mock.calls.map(([dependencies]) => dependencies.app)).toEqual([firstApi, secondApi]);
  expect(factories.mcp).toHaveBeenNthCalledWith(1, {
    app: firstApi,
    createIdentity: factories.identity,
    resolveBearerPrincipal: factories.auth.mock.calls[0][0].resolveBearerPrincipal,
  });
  expect(factories.mcp).toHaveBeenNthCalledWith(2, {
    app: secondApi,
    createIdentity: factories.identity,
    resolveBearerPrincipal: factories.auth.mock.calls[1][0].resolveBearerPrincipal,
  });
});

function administration(): NotificationAdministration {
  return { send: vi.fn(), previewRecipients: vi.fn(), findByRequest: vi.fn(), list: vi.fn(), inspect: vi.fn() };
}

test("a failed MCP initialization can retry without rebuilding its API", async () => {
  const failure = new Error("mcp_initialization_failed");
  factories.mcp.mockImplementationOnce(() => {
    throw failure;
  });
  const app = createAdminApplication();
  const request = new Request("https://example.test/probe");

  await expect(app.mcp.fetch(request, {} as Env, {} as ExecutionContext)).rejects.toBe(failure);
  await expect(app.mcp.fetch(request, {} as Env, {} as ExecutionContext)).resolves.toBeInstanceOf(Response);
  expect(factories.api).toHaveBeenCalledTimes(1);
  expect(factories.mcp).toHaveBeenCalledTimes(2);
});

test("credential callbacks acquire only their invocation's narrow identity reader", async () => {
  createAdminApplication();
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
