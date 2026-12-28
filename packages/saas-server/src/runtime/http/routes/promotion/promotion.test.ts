/** @aiPurpose Exercise real public Promotion policy guards before validation and native service calls. */
import { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { assertOperationAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";

const { redeem, checkIn, overview } = vi.hoisted(() => ({ redeem: vi.fn(), checkIn: vi.fn(), overview: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/runtime/operation-trace.ts", () => ({
  traceApiOperation: async ({ guard, next }: { guard: () => unknown; next: () => Promise<void> }) => {
    await guard();
    await next();
  },
}));

const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");
const { runWithPrincipal } = await import("@xsaas/saas-server/runtime/operation/principal.ts");
const { promotionRouter } = await import("./index");
const { createContractRoutes } = await import("@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts");
const { createApiOperation } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");

const { createApiAuth } = await import("@xsaas/saas-server/runtime/http/middleware/auth.ts");
const apiOperation = createApiOperation({
  assertAudience: assertOperationAudience,
  authenticate: createApiAuth({
    resolveBearerPrincipal: async () => null,
    getApiKeyPrincipal: async () => null,
    revalidateApiKeyPrincipal: async (principal) => principal,
  }),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "web", contextId: null }),
});
const promotion = {
  redeemCode: redeem, claimCheckIn: checkIn, getOverview: overview,
  getCheckIn: vi.fn(), listRewards: vi.fn(), listReferrals: vi.fn(),
};
const createContext = vi.fn(() => ({ promotion }));
const app = new Hono<ApiEnv>().basePath(API_V1_BASE_PATH);
app.onError((error, c) => c.json({ code: error instanceof ActionError ? error.code : "INTERNAL_SERVER_ERROR" }, error instanceof ActionError && error.code === "FORBIDDEN" ? 403 : 400));
app.route("/", createContractRoutes({ router: promotionRouter, basePath: API_V1_BASE_PATH, guard: apiOperation, createContext }));

beforeEach(() => {
  vi.clearAllMocks();
});

test("a team credential is refused before malformed body validation or any customer call", async () => {
  const response = await runWithPrincipal(principal({ teamId: "team-1", scopes: ["promotion:write"] }), () => app.request(`${API_V1_BASE_PATH}/promotions/redemptions`, { method: "POST", body: "{" }));
  expect(response.status).toBe(403);
  expect(redeem).not.toHaveBeenCalled();
  expect(createContext).not.toHaveBeenCalled();
});

test("read scope cannot redeem even when the request body is malformed", async () => {
  const response = await runWithPrincipal(principal({ scopes: ["promotion:read"] }), () => app.request(`${API_V1_BASE_PATH}/promotions/redemptions`, { method: "POST", body: "{" }));
  expect(response.status).toBe(403);
  expect(redeem).not.toHaveBeenCalled();
  expect(createContext).not.toHaveBeenCalled();
});

test("public redemption refuses an injected beneficiary or trusted clock", async () => {
  const response = await runWithPrincipal(principal({ scopes: ["promotion:write"] }), () => app.request(`${API_V1_BASE_PATH}/promotions/redemptions`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "MyCode", requestKey: "stable-attempt", userId: "another-user", now: 1 }),
  }));
  expect(response.status).toBe(400);
  expect(redeem).not.toHaveBeenCalled();
});

test("redemption preserves the exact stable request and a native refusal", async () => {
  redeem.mockResolvedValue({ ok: false, error: { code: "limit_reached" } });
  const response = await runWithPrincipal(principal({ scopes: ["promotion:write"] }), () => app.request(`${API_V1_BASE_PATH}/promotions/redemptions`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "MyCode", requestKey: "stable-attempt" }),
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: false, error: { code: "limit_reached" } });
  expect(redeem).toHaveBeenCalledExactlyOnceWith({ code: "MyCode", requestKey: "stable-attempt" });
});

function principal({ scopes, teamId }: { scopes: ApiPrincipal["scopes"]; teamId?: string }): ApiPrincipal {
  return {
    kind: "api-key", keyId: "key-1", userId: "user-1", scopes,
    audience: teamId ? { type: "team", teamId } : { type: "personal" }, teams: [],
    user: { id: "user-1", email: "person@example.test", firstName: null, lastName: null, role: ROLES_ENUM.USER,
      emailVerified: true, emailVerifiedAt: new Date(0), avatar: null, preferredLocale: null, createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
}
