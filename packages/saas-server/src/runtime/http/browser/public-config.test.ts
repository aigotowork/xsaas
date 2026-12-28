/** @aiPurpose Exercise bootstrap projection, cache headers and failure semantics through native HTTP transport. */
import { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { PublicConfig } from "@xsaas/app/config/contracts.ts";
import { AUTH_SESSION_PRESENT_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { SESSION_NO_STORE_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";

const { getPublicConfig, getSessionFromRequestCookies, touchUserLastActiveAt, consumeRateLimit } = vi.hoisted(() => ({
  getPublicConfig: vi.fn(),
  getSessionFromRequestCookies: vi.fn(),
  touchUserLastActiveAt: vi.fn(),
  consumeRateLimit: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => "192.0.2.1" }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts")>(),
  consumeRateLimit,
}));
vi.mock("@xsaas/saas-server/runtime/http/runtime/operation-trace.ts", () => ({
  traceApiOperation: async ({ guard, next }: { guard: () => Promise<void>; next: () => Promise<void> }) => {
    await guard();
    await next();
  },
}));

const { createContractRoutes } = await import("@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts");
const { problemJsonErrorHandler } = await import("@xsaas/saas-server/runtime/http/middleware/problem-json.ts");
const { createBrowserHttpOperation } = await import("@xsaas/saas-server/runtime/http/runtime/browser-operation.ts");
const { bootstrapRouter } = await import("./bootstrap");
const { RATE_LIMITS, RateLimitError } = await import("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts");

const browserHttpOperation = createBrowserHttpOperation({
  readCookieSession: getSessionFromRequestCookies,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "web", contextId: null }),
});
const app = new Hono<ApiEnv>();
app.onError(problemJsonErrorHandler);
app.route("/", createContractRoutes({ router: bootstrapRouter, basePath: "", guard: browserHttpOperation, createContext: () => ({ getPublicConfig, touchUserLastActiveAt }) }));

beforeEach(() => {
  vi.resetAllMocks();
  consumeRateLimit.mockResolvedValue(null);
  getSessionFromRequestCookies.mockResolvedValue(null);
});

test("serves the public projection without caching the operational state", async () => {
  const config = {
    authProviders: [], isGoogleSSOEnabled: false, isTurnstileEnabled: false, turnstileSiteKey: null,
    isBillingEnabled: true, isBillingCheckoutEnabled: false, stripePublishableKey: "pk_test_fixture",
    analytics: { enabled: false, state: "off", measurementId: null },
  } satisfies PublicConfig;
  getPublicConfig.mockResolvedValue(config);
  const response = await app.request("/api/public-config");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe(SESSION_NO_STORE_CACHE_CONTROL);
  expect(await response.json()).toEqual(config);
  expect(getSessionFromRequestCookies).not.toHaveBeenCalled();
  expect(consumeRateLimit).not.toHaveBeenCalled();
});

test("does not expose persistence errors or fall back to deployment defaults", async () => {
  getPublicConfig.mockRejectedValue(new Error("private-storage-sentinel"));
  const response = await app.request("/api/public-config");
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const body = await response.text();
  expect(JSON.parse(body)).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  expect(body).not.toContain("private-storage-sentinel");
});

test("returns an anonymous session and expires only the browser hint cookie", async () => {
  const response = await app.request("/api/get-session");

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ session: null });
  expect(response.headers.get("cache-control")).toBe(SESSION_NO_STORE_CACHE_CONTROL);
  expect(response.headers.get("pragma")).toBe("no-cache");
  expect(response.headers.get("expires")).toBe("0");
  expect(response.headers.get("set-cookie")).toContain(`${AUTH_SESSION_PRESENT_COOKIE_NAME}=`);
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(getSessionFromRequestCookies).toHaveBeenCalledOnce();
  expect(touchUserLastActiveAt).not.toHaveBeenCalled();
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...RATE_LIMITS.GET_SESSION_API, clientIp: "192.0.2.1" });
});

test("preserves the cookie application projection and touches user activity", async () => {
  const session: CookieSession = {
    kind: "cookie", id: "session-fixture", userId: "user-fixture", createdAt: 0, expiresAt: 60_000,
    teams: [{
      id: "team-fixture", kind: "shared", name: "Workspace", slug: "workspace",
      role: { id: "role-fixture", name: "Member", isSystemRole: false }, permissions: ["read"],
      planId: null, subscriptionStatus: null,
    }], selectedTeam: "team-fixture",
    user: {
      id: "user-fixture", email: "user@example.test", firstName: null, lastName: null, avatar: null,
      role: "user", emailVerified: true, emailVerifiedAt: null, preferredLocale: null,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null,
    },
  };
  getSessionFromRequestCookies.mockResolvedValue(session);

  const response = await app.request("/api/get-session", { headers: { cookie: "session-fixture=opaque" } });

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(JSON.parse(JSON.stringify({ session })));
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(touchUserLastActiveAt).toHaveBeenCalledExactlyOnceWith(session.userId);
  expect(getSessionFromRequestCookies).toHaveBeenCalledOnce();
});

test("session lookup failure stays a transport error and preserves the hint cookie", async () => {
  getSessionFromRequestCookies.mockRejectedValue(new Error("private-session-sentinel"));

  const response = await app.request("/api/get-session");

  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe(SESSION_NO_STORE_CACHE_CONTROL);
  expect(response.headers.get("pragma")).toBe("no-cache");
  expect(response.headers.get("expires")).toBe("0");
  expect(response.headers.get("set-cookie")).toBeNull();
  const body = await response.text();
  expect(JSON.parse(body)).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  expect(body).not.toContain("private-session-sentinel");
  expect(touchUserLastActiveAt).not.toHaveBeenCalled();
});

test("the existing soft session limit rejects before reading the cookie session", async () => {
  consumeRateLimit.mockRejectedValue(new RateLimitError(60));

  const response = await app.request("/api/get-session");

  expect(response.status).toBe(429);
  expect(response.headers.get("cache-control")).toBe(SESSION_NO_STORE_CACHE_CONTROL);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(await response.json()).toMatchObject({ code: "RATE_LIMITED" });
  expect(getSessionFromRequestCookies).not.toHaveBeenCalled();
});
