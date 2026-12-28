// The two properties of the internal MCP boundary: any internal scope opens a session, and a
// refusal is a problem+json 4xx rather than the handler's JSON-RPC 500.

import { Hono } from "hono";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";

vi.mock("server-only", () => ({}));

// `@/lib/api/errors` reaches the rate limiter, which reaches the Worker runtime bindings.
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({
  getIP: vi.fn(),
}));

vi.mock("@xsaas/saas-server/runtime/utils/is-test-mode.ts", () => ({
  isTestMode: () => false,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({
  checkRateLimit: vi.fn(),
  resetRateLimit: vi.fn(),
}));

const mcpHandler = vi.fn(() => Promise.resolve(new Response("ok")));

vi.mock("agents/mcp/server", () => ({
  createMcpHandler: () => mcpHandler,
  getMcpAuthContext: () => undefined,
}));

vi.mock("@xsaas/saas-server/runtime/http/admin/generated-document.ts", () => ({ adminApiDocument: () => ({}) }));
vi.mock("@xsaas/saas-server/runtime/mcp/derived-server.ts", () => ({ buildDerivedMcpServer: vi.fn() }));

const assertAnyAdminPrincipal = vi.fn();
const principalFromBearerProps = vi.fn();

const { createAdminMcpApiHandler } = await import("@xsaas/saas-server/runtime/mcp/admin.ts");
const adminMcpApiHandler = createAdminMcpApiHandler({
  app: new Hono<ApiEnv>(),
  createIdentity: () => ({ assertAnyPrincipal: assertAnyAdminPrincipal, isLiveAdmin: vi.fn(), assertPrincipal: vi.fn() }),
  resolveBearerPrincipal: principalFromBearerProps,
});

function principalWithScopes(scopes: string[]): ApiPrincipal {
  return {
    kind: "api-key",
    keyId: "key-1",
    userId: "user-1",
    user: {} as ApiPrincipal["user"],
    teams: [],
    scopes: scopes as ApiPrincipal["scopes"],
    audience: { type: "personal" },
  };
}

async function callHandler(props: unknown): Promise<Response> {
  const request = new Request("https://example.test/mcp/admin", { method: "POST" });

  return await adminMcpApiHandler.fetch(
    request,
    {} as Env,
    { props } as ExecutionContext,
  );
}

describe("adminMcpApiHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    principalFromBearerProps.mockReset();
    assertAnyAdminPrincipal.mockResolvedValue(undefined);
  });

  test("a write-only credential opens a session", async () => {
    const principal = principalWithScopes(["admin:write"]);
    principalFromBearerProps.mockResolvedValue(principal);

    const response = await callHandler({ credentialKind: "api-key" });

    expect(assertAnyAdminPrincipal).toHaveBeenCalledWith({ principal });
    expect(principalFromBearerProps).toHaveBeenCalledWith({ credentialKind: "api-key" });
    expect(mcpHandler).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  // No scope is named here on purpose: the guard owns the "any internal scope" rule, so this
  // boundary hands every credential over rather than deciding a scope for it.
  test("a credential holding nothing internal is handed to the guard unchanged", async () => {
    const principal = principalWithScopes(["profile:read"]);
    principalFromBearerProps.mockResolvedValue(principal);

    await callHandler({ credentialKind: "api-key" });

    expect(assertAnyAdminPrincipal).toHaveBeenCalledWith({ principal });
  });

  test("a refused credential gets a problem+json 403, not the handler", async () => {
    principalFromBearerProps.mockResolvedValue(principalWithScopes(["admin:read"]));
    assertAnyAdminPrincipal.mockRejectedValue(new ActionError("FORBIDDEN", "Not authorized."));

    const response = await callHandler({ credentialKind: "api-key" });

    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    // The endpoint stays unadvertised: no challenge points a non-admin at it.
    expect(response.headers.get("www-authenticate")).toBeNull();
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    expect(mcpHandler).not.toHaveBeenCalled();
  });

  test("a missing credential gets a 401 rather than a JSON-RPC internal error", async () => {
    principalFromBearerProps.mockResolvedValue(null);

    const response = await callHandler(undefined);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "NOT_AUTHORIZED" });
    expect(assertAnyAdminPrincipal).not.toHaveBeenCalled();
    expect(mcpHandler).not.toHaveBeenCalled();
  });

  test("an authoritative resolver failure returns 503 before acquiring identity", async () => {
    principalFromBearerProps.mockRejectedValue(new ActionError("SERVICE_UNAVAILABLE", "Credential admission is unavailable."));

    const response = await callHandler({ credentialKind: "api-key" });

    expect(response.status).toBe(503);
    expect(response.headers.get("www-authenticate")).toBeNull();
    expect(await response.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(assertAnyAdminPrincipal).not.toHaveBeenCalled();
    expect(mcpHandler).not.toHaveBeenCalled();
  });
});
