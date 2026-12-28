/** @aiPurpose Exercise the verification contract through real browser Action and Hono header adapters. */
import { beforeEach, expect, test, vi } from "vitest";
import { Hono } from "hono";

const runtime = vi.hoisted(() => ({
  verify: vi.fn(), quota: vi.fn(), cookieSet: vi.fn(), cookies: new Map<string, string>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/identity/auth.ts", () => ({ createApplicationAuth: () => ({ api: { verifyEmail: runtime.verify } }) }));
vi.mock("@xsaas/saas-server/composition/identity/index.ts", async () => {
  const { createAccountRecovery } = await import("@xsaas/saas-server/modules/account/reset-password.ts");
  const { createApplicationAuth } = await import("@xsaas/saas-server/composition/identity/auth.ts");
  return { requireApplicationLiveBrowserAdmin: vi.fn(), createApplicationAccountRecovery: () => createAccountRecovery({
    auth: createApplicationAuth().api, captcha: { isEnabled: async () => false, validate: async () => true },
  }) };
});
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "stale=request", "accept-language": "es" }),
  cookies: async () => ({
    toString: () => [...runtime.cookies].map(([key, value]) => `${key}=${value}`).join("; "),
    set: runtime.cookieSet,
  }),
}));
vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", async () => {
  const { createSafeActionClient } = await import("next-safe-action");
  const { z } = await import("zod");
  const { runWithFrameworkRequest } = await import("@xsaas/saas-vinext/utils/request-transport.ts");
  return { actionClient: createSafeActionClient({ defineMetadataSchema: () => z.object({ actionName: z.string() }) })
    .use(({ next }) => runWithFrameworkRequest({ method: "POST", run: next })) };
});
vi.mock("@xsaas/saas-vinext/i18n/server.ts", () => ({ getLocale: async () => "en" }));
vi.mock("@xsaas/saas-server/composition/analytics/index.ts", () => ({ createApplicationAnalytics: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireCookieSession: vi.fn(), requireVerifiedEmail: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({ RATE_LIMITS: { EMAIL: { max: 5 } }, consumeRateLimit: runtime.quota }));
vi.mock("@xsaas/saas-server/runtime/http/middleware/rate-limit.ts", () => ({ authedRateLimit: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/runtime/operation-trace.ts", () => ({ traceApiOperation: async ({ guard, next }: { guard: () => Promise<void>; next: () => Promise<void> }) => { await guard(); await next(); } }));

const { API_V1_BASE_PATH } = await import("@xsaas/app/config/constants.ts");
const { verifyEmailRouter } = await import("@xsaas/saas-server/runtime/http/routes/authentication/verify-email.ts");
const { createContractRoutes } = await import("@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts");
const { createApiOperation } = await import("@xsaas/saas-server/runtime/http/runtime/operation.ts");
const { createApplicationAccountRecovery } = await import("@xsaas/saas-server/composition/identity/index.ts");
const apiOperation = createApiOperation({
  authenticate: (_c, next) => next(),
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
  readCookieSession: async () => {
    throw new Error("Email proof transport must not require a browser session.");
  },
  isLiveAdmin: async () => {
    throw new Error("Email proof transport must not inspect browser admin identity.");
  },
});
const { verifyEmailAction } = await import("@xsaas/app/generated/actions/verify-email.ts");

beforeEach(() => {
  vi.clearAllMocks();
  runtime.cookies.clear();
  runtime.cookies.set("current", "mutable");
  runtime.quota.mockResolvedValue(null);
  const headers = new Headers({ "cache-control": "no-store" });
  headers.append("set-cookie", "native-session=test-session; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600");
  headers.append("set-cookie", "session-hint=1; Secure; SameSite=Lax; Path=/");
  runtime.verify.mockResolvedValue(Response.json({ status: true }, { headers }));
});

test("generated browser Action applies every native cookie with its attributes and uses current cookies", async () => {
  const result = await verifyEmailAction({ token: "proof" });
  expect(result?.data).toEqual({ success: true });
  expect(runtime.verify.mock.calls[0][0].headers.get("cookie")).toBe("current=mutable");
  expect(runtime.cookieSet).toHaveBeenCalledWith("native-session", "test-session", expect.objectContaining({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 }));
  expect(runtime.cookieSet).toHaveBeenCalledWith("session-hint", "1", expect.objectContaining({ secure: true, path: "/" }));
  expect(runtime.quota).toHaveBeenCalledTimes(1);
});

test("Hono contract transport returns native cookies and cache headers with the contract response", async () => {
  const app = new Hono().basePath(API_V1_BASE_PATH);
  app.route("/", createContractRoutes({ router: verifyEmailRouter, basePath: API_V1_BASE_PATH, guard: apiOperation, createContext: () => ({ recovery: createApplicationAccountRecovery() }) }));
  const response = await app.request(`${API_V1_BASE_PATH}/auth/verify-email`, {
    method: "POST", headers: { "content-type": "application/json", cookie: "http=existing" }, body: JSON.stringify({ token: "proof" }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ success: true });
  expect(runtime.verify.mock.calls[0][0].headers.get("cookie")).toBe("http=existing");
  expect(response.headers.getSetCookie()).toHaveLength(2);
  expect(response.headers.getSetCookie()).toEqual(expect.arrayContaining([expect.stringContaining("native-session=test-session"), expect.stringContaining("session-hint=1")]));
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(runtime.quota).toHaveBeenCalledTimes(1);
});
