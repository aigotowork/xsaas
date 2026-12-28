/** @aiPurpose Verify public API Key transport policy, native feature refusals and secret projection. */
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { RuntimeFeatures } from "@xsaas/app/config/features/contracts.ts";
import { API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { assertAccountAudience, assertOperationAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";

vi.mock("server-only", () => ({}));
const { createApiKeyService, createApiKeyFeaturePolicy } = await import("@xsaas/saas-server/modules/api-keys/index.ts");
const { createContractRoutes } = await import("@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts");
const { createApiOperation } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");
const { createApiAuth } = await import("@xsaas/saas-server/runtime/http/middleware/auth.ts");
const apiOperation = createApiOperation({
  assertAudience: assertOperationAudience,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
  readCookieSession: async () => {
    throw new Error("Bearer transport must not inspect a cookie session.");
  },
  isLiveAdmin: async () => {
    throw new Error("Public bearer transport must not inspect browser admin identity.");
  },
  authenticate: createApiAuth({
    resolveBearerPrincipal: async () => null,
    getApiKeyPrincipal: async () => null,
    revalidateApiKeyPrincipal: async (principal) => principal,
  }),
});
const { runWithPrincipal, toApiAudience, getBearerPrincipal } = await import("@xsaas/saas-server/runtime/operation/principal.ts");
const { problemJsonErrorHandler } = await import("@xsaas/saas-server/runtime/http/middleware/problem-json.ts");
const { apiKeyRouter } = await import("./api-keys");
const { credentialRouter } = await import("./credential");
const getRuntimeFeatures = vi.fn<() => Promise<RuntimeFeatures>>();
const requireVerifiedEmail = vi.fn();
const deleteApiKeysByIds = vi.fn();
const storageRead = vi.fn();

const KEY = {
  id: "akey_contract",
  userId: "user_contract",
  name: "Contract test",
  keyPrefix: "test_",
  last4: "abcd",
  scopes: ["teams:read"],
  teamId: null,
  createdAt: new Date(0),
  lastUsedAt: null,
  expiresAt: null,
  revokedAt: null,
  keyHash: "private-hash",
  secret: "one-time-secret",
} satisfies ApiKeySummary & Record<string, unknown>;

const services = createApiKeyService({
  repo: {
    findLiveParent: storageRead, insertWithAudit: vi.fn(),
    listPersonal: storageRead, listTeam: storageRead, findManaged: storageRead,
    findOwner: storageRead, replaceScopesWithAudit: vi.fn(),
  },
  access: { requireVerifiedEmail, getBearerPrincipal, assertAccountAudience, requireTeamPermission: vi.fn() },
  feature: createApiKeyFeaturePolicy({ readEnabled: async () => (await getRuntimeFeatures()).apiKeys.enabled }),
  maintenance: { deleteApiKeysByIds }, now: () => new Date(), createId: () => "fixture",
  generate: vi.fn(), deleteCache: vi.fn(),
});
const apiKeyRoutes = createContractRoutes({ router: apiKeyRouter, basePath: API_V1_BASE_PATH, guard: apiOperation, createContext: () => ({ keys: services }) });
const app = new Hono<ApiEnv>().basePath(API_V1_BASE_PATH);
app.onError(problemJsonErrorHandler);
app.route("/", apiKeyRoutes);
app.route("/", createContractRoutes({ router: credentialRouter, basePath: API_V1_BASE_PATH, guard: apiOperation }));

function request({
  method = "GET", path = "/api-keys", scopes = ["api-keys:read", "api-keys:write"],
  teamId = null, body,
}: {
  method?: string;
  path?: string;
  scopes?: ApiPrincipal["scopes"];
  teamId?: string | null;
  body?: unknown;
} = {}) {
  // The auth layer owns credential admission; this suite begins with an admitted OAuth caller.
  const principal = {
    kind: "oauth-grant", clientId: "client_contract", userId: KEY.userId,
    scopes, audience: toApiAudience(teamId),
  } as ApiPrincipal;

  return runWithPrincipal(principal, () => app.request(`${API_V1_BASE_PATH}${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  }));
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.mocked(getRuntimeFeatures).mockResolvedValue({ apiKeys: { enabled: true } } as RuntimeFeatures);
  vi.mocked(requireVerifiedEmail).mockResolvedValue({ userId: KEY.userId } as Awaited<ReturnType<typeof requireVerifiedEmail>>);
  storageRead.mockImplementation(async (input) => "keyId" in input ? KEY : [KEY]);

});

describe("public API Key transport", () => {
  test.each([
    { method: "GET", path: "/api-keys" },
    { method: "POST", path: "/api-keys", body: {} },
    { method: "PATCH", path: `/api-keys/${KEY.id}`, body: {} },
    { method: "DELETE", path: `/api-keys/${KEY.id}` },
  ])("refuses missing scope and team audiences before service work: $method $path", async (operation) => {
    for (const policy of [{ scopes: [] }, { teamId: "team_other" }]) {
      const response = await request({ ...operation, ...policy });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
    }
    expect(requireVerifiedEmail).not.toHaveBeenCalled();
    expect(storageRead).not.toHaveBeenCalled();
  });

  test.each([
    { method: "POST", path: "/api-keys", body: { name: "test", scopes: ["teams:read"] } },
    { method: "PATCH", path: `/api-keys/${KEY.id}`, body: { scopes: ["teams:read"] } },
  ])("passes native feature errors through $method $path", async (operation) => {
    vi.mocked(getRuntimeFeatures).mockResolvedValue({ apiKeys: { enabled: false } } as RuntimeFeatures);
    const disabled = await request(operation);
    expect(disabled.status).toBe(409);
    expect(await disabled.json()).toMatchObject({ code: "PRECONDITION_FAILED", detail: expect.stringContaining("disabled") });
    expect(storageRead).not.toHaveBeenCalled();

    vi.mocked(getRuntimeFeatures).mockRejectedValue(new Error("Feature store unavailable"));
    const unavailable = await request(operation);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE", detail: expect.stringContaining("could not be read") });
    expect(storageRead).not.toHaveBeenCalled();
  });

  test("native listing and revocation remain available to OAuth while disabled", async () => {
    vi.mocked(getRuntimeFeatures).mockResolvedValue({ apiKeys: { enabled: false } } as RuntimeFeatures);
    const listed = await request();
    expect(listed.status).toBe(200);
    const content = await listed.text();
    expect(content).not.toContain(KEY.secret);
    expect(content).not.toContain(KEY.keyHash);

    const revoked = await request({ method: "DELETE", path: `/api-keys/${KEY.id}` });
    expect(revoked.status).toBe(200);
    expect(await revoked.json()).toEqual({ success: true });
    expect(deleteApiKeysByIds).toHaveBeenCalled();
    expect(getRuntimeFeatures).not.toHaveBeenCalled();
  });

  test("create returns the secret once while list and update project metadata only", async () => {
    vi.spyOn(services, "createApiKeyFromInput").mockResolvedValue({ key: KEY, secret: KEY.secret });
    vi.spyOn(services, "updateApiKeyScopes").mockResolvedValue(KEY);
    const created = await request({ method: "POST", body: { name: KEY.name, scopes: KEY.scopes } });
    expect(created.status).toBe(201);
    const result = await created.json();
    expect(result).toMatchObject({ secret: KEY.secret, key: { id: KEY.id } });
    expect(result).not.toHaveProperty("key.secret");
    expect(result).not.toHaveProperty("key.keyHash");

    for (const operation of [{}, { method: "PATCH", path: `/api-keys/${KEY.id}`, body: { scopes: KEY.scopes } }]) {
      const response = await request(operation);
      expect(response.status).toBe(200);
      const content = await response.text();
      expect(content).not.toContain(KEY.secret);
      expect(content).not.toContain(KEY.keyHash);
    }
  });

  test("rejects internal-scope output and sanitizes invalid create output before logging", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(services, "updateApiKeyScopes").mockResolvedValue({ ...KEY, scopes: ["admin:read"] });
    const refused = await request({ method: "PATCH", path: `/api-keys/${KEY.id}`, body: { scopes: KEY.scopes } });
    expect(refused.status).toBe(500);
    expect(await refused.text()).not.toContain("admin:");

    vi.spyOn(services, "createApiKeyFromInput").mockResolvedValue({ key: KEY, secret: { value: KEY.secret } } as unknown as Awaited<ReturnType<typeof services.createApiKeyFromInput>>);
    const invalid = await request({ method: "POST", body: { name: KEY.name, scopes: KEY.scopes } });
    expect(invalid.status).toBe(500);
    expect(await invalid.text()).not.toContain(KEY.secret);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(KEY.secret);
    expect(JSON.stringify(logged.mock.calls)).not.toContain(KEY.keyHash);
  });

  test("credential introspection remains unscoped and reports only the caller's audience", async () => {
    const response = await request({ path: "/credential", scopes: [], teamId: "team_contract" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "oauth-grant", audience: "team", team: { id: "team_contract" }, scopes: [] });
    expect(storageRead).not.toHaveBeenCalled();
  });
});
