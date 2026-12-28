import { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { MCP_PATH } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { createMcpApiHandler } from "./index";

const { mcpHandler, buildServer } = vi.hoisted(() => ({ mcpHandler: vi.fn(), buildServer: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/openapi/document.ts", () => ({ apiDocument: () => ({}) }));
vi.mock("@xsaas/saas-server/runtime/mcp/derived-server.ts", () => ({ buildDerivedMcpServer: buildServer }));
vi.mock("agents/mcp/server", () => ({
  getMcpAuthContext: () => undefined,
  createMcpHandler: (factory: (info: { requestInfo: Request }) => Promise<unknown>) => async (request: Request) => {
    mcpHandler(request);
    await factory({ requestInfo: request });
    return new Response("ok");
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

test("separate public handlers resolve their own credentials and share the admitted principal with their factory", async () => {
  const firstPrincipal = credential("user-1");
  const secondPrincipal = credential("user-2");
  const firstResolver = vi.fn<BearerPrincipalResolver>().mockResolvedValue(firstPrincipal);
  const secondResolver = vi.fn<BearerPrincipalResolver>().mockResolvedValue(secondPrincipal);
  const firstApp = new Hono<ApiEnv>();
  const secondApp = new Hono<ApiEnv>();
  const first = createMcpApiHandler({ app: firstApp, resolveBearerPrincipal: firstResolver });
  const second = createMcpApiHandler({ app: secondApp, resolveBearerPrincipal: secondResolver });
  const props = { credentialKind: "oauth-grant" };
  const request = new Request(`https://example.test${MCP_PATH}`);

  for (const [handler, app, principal] of [[first, firstApp, firstPrincipal], [second, secondApp, secondPrincipal], [first, firstApp, firstPrincipal]] as const) {
    const response = await handler.fetch(request, {} as Env, { props } as ExecutionContext);
    expect(response.status).toBe(200);
    expect(buildServer).toHaveBeenLastCalledWith(expect.objectContaining({ app, principal, requestInfo: request }));
  }
  expect(firstResolver).toHaveBeenCalledTimes(2);
  expect(firstResolver).toHaveBeenCalledWith(props);
  expect(secondResolver).toHaveBeenCalledExactlyOnceWith(props);
});

test.each([
  { failure: null, status: 401, code: "NOT_AUTHORIZED" },
  { failure: new ActionError("SERVICE_UNAVAILABLE", "Credential state unavailable."), status: 503, code: "SERVICE_UNAVAILABLE" },
])("refuses before the MCP SDK when resolution returns $status", async ({ failure, status, code }) => {
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>();
  if (failure) {
    resolveBearerPrincipal.mockRejectedValue(failure);
  } else {
    resolveBearerPrincipal.mockResolvedValue(null);
  }
  const handler = createMcpApiHandler({ app: new Hono<ApiEnv>(), resolveBearerPrincipal });
  const response = await handler.fetch(new Request(`https://example.test${MCP_PATH}`), {} as Env, { props: {} } as ExecutionContext);

  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toBe("application/problem+json");
  expect(await response.json()).toMatchObject({ status, code });
  expect(mcpHandler).not.toHaveBeenCalled();
  expect(buildServer).not.toHaveBeenCalled();
});

function credential(userId: string): ApiPrincipal {
  return {
    kind: "oauth-grant", clientId: "client-1", userId,
    user: {} as ApiPrincipal["user"], teams: [], scopes: [], audience: { type: "personal" },
  };
}
