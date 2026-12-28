import { Hono } from "hono";
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALES, LOCALE_COOKIE_NAME, LOCALE_HEADER_NAME } from "@xsaas/app/config/i18n/config.ts";
import type { ApiEnv } from "../types";
import { createHttpOperationContext, runWithHttpOperation } from "./operation-context";
import { readRequestTransportHeaders, applyRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { getScopedCookieSessionReader } from "@xsaas/saas-server/modules/identity/auth/cookie-session-scope.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import type { OperationCapabilityGuard, OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));

const pageLocale = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
const unservedLocale = LOCALES.find((locale) => !ENABLED_LOCALES.includes(locale)) ?? `${ENABLED_LOCALES.join("-")}-not-served`;

test.each([
  { label: "page locale wins stale cookie and negotiation", rpc: true, header: pageLocale, cookie: DEFAULT_LOCALE, acceptLanguage: DEFAULT_LOCALE, expected: pageLocale },
  { label: "explicit bare-page default wins stale cookie", rpc: true, header: DEFAULT_LOCALE, cookie: pageLocale, acceptLanguage: pageLocale, expected: DEFAULT_LOCALE },
  { label: "absent header keeps cookie", rpc: true, header: undefined, cookie: pageLocale, acceptLanguage: DEFAULT_LOCALE, expected: pageLocale },
  { label: "empty header keeps cookie", rpc: true, header: "", cookie: pageLocale, acceptLanguage: DEFAULT_LOCALE, expected: pageLocale },
  { label: "unserved header keeps cookie", rpc: true, header: unservedLocale, cookie: pageLocale, acceptLanguage: DEFAULT_LOCALE, expected: pageLocale },
  { label: "combined header keeps cookie", rpc: true, header: `${DEFAULT_LOCALE},${pageLocale}`, cookie: pageLocale, acceptLanguage: DEFAULT_LOCALE, expected: pageLocale },
  { label: "invalid header keeps negotiation without a cookie", rpc: true, header: "not a locale", cookie: undefined, acceptLanguage: pageLocale, expected: pageLocale },
  { label: "absent signals use default", rpc: true, header: undefined, cookie: undefined, acceptLanguage: undefined, expected: DEFAULT_LOCALE },
  { label: "non-RPC ignores page header", rpc: false, header: pageLocale, cookie: DEFAULT_LOCALE, acceptLanguage: DEFAULT_LOCALE, expected: DEFAULT_LOCALE },
  { label: "bearer HTTP ignores page header", rpc: false, bearer: true, header: pageLocale, cookie: DEFAULT_LOCALE, acceptLanguage: DEFAULT_LOCALE, expected: DEFAULT_LOCALE },
])("HTTP request locale: $label", async ({ rpc, bearer, header, cookie, acceptLanguage, expected }) => {
  const readCookieSession = vi.fn(async () => null);
  const createAnalyticsAttribution = vi.fn(() => async () => ({ sourceSurface: "rest" as const, contextId: null }));
  const policy: OperationPolicy = bearer
    ? { auth: "bearer", serverAction: false, scope: null, audience: "any", http: { bodyType: "json" } }
    : { auth: "none", serverAction: "identity", http: { bodyType: rpc ? "rpc" : "json" } };
  const path = bearer ? "/api/v1/me" : "/api/browser/operations/signUp";
  const app = new Hono<ApiEnv>();
  app.post(path, async (c) => {
    const operation = await createHttpOperationContext({
      c, policy, readCookieSession,
      isLiveAdmin: async () => false, createAnalyticsAttribution,
    });
    return c.json({ locale: await operation.getLocale() });
  });
  const headers = new Headers();
  if (header !== undefined) {
    headers.set(LOCALE_HEADER_NAME, header);
  }
  if (cookie !== undefined) {
    headers.set("cookie", `${LOCALE_COOKIE_NAME}=${cookie}`);
  }
  if (acceptLanguage !== undefined) {
    headers.set("accept-language", acceptLanguage);
  }
  const response = await app.request(path, { method: "POST", headers });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ locale: expected });
  expect(readCookieSession).not.toHaveBeenCalled();
  expect(createAnalyticsAttribution).not.toHaveBeenCalled();
});

test("native auth re-reads written cookies while admission remains a single snapshot", async () => {
  const readCookieSession = vi.fn(async (__input: { headers: Headers }) => null);
  const app = new Hono<ApiEnv>();
  app.post("/auth", async (c) => {
    const operation = await createHttpOperationContext({
      c, policy: { auth: "none", serverAction: "identity" }, readCookieSession,
      isLiveAdmin: async () => false,
      createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
    });
    await operation.getCookieSession?.();
    const headers = new Headers({ "cache-control": "private, no-store", "x-private-upstream": "discard" });
    headers.append("set-cookie", "session=fresh%2Btoken; Path=/; HttpOnly");
    headers.append("set-cookie", "stale=; Max-Age=0; Path=/");
    headers.append("set-cookie", "expired=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/");
    await operation.applyResponseHeaders?.(headers);
    await operation.getCookieSession?.();
    const requestHeaders = await operation.getRequestHeaders?.();
    return c.json({ cookie: requestHeaders?.get("cookie") });
  });

  const response = await app.request("/auth", {
    method: "POST", headers: { cookie: "session=old; keep=original%2Bvalue; stale=value; expired=value" },
  });
  expect(await response.json()).toEqual({ cookie: "session=fresh%2Btoken; keep=original%2Bvalue" });
  expect(response.headers.getSetCookie()).toHaveLength(3);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.has("x-private-upstream")).toBe(false);
  expect(readCookieSession).toHaveBeenCalledTimes(2);
  expect(readCookieSession.mock.calls.map(([input]) => input.headers.get("cookie"))).toEqual([
    "session=old; keep=original%2Bvalue; stale=value; expired=value",
    "session=fresh%2Btoken; keep=original%2Bvalue",
  ]);
});

test("HTTP forwards the explicit capability guard into its memoized operation admission", async () => {
  const assertCapability = vi.fn<OperationCapabilityGuard>(async () => {});
  const readCookieSession = vi.fn(async () => null);
  const app = new Hono<ApiEnv>();
  app.get("/capability", async (c) => {
    const operation = await createHttpOperationContext({
      c, policy: { auth: "none", serverAction: "fixture", capability: "cms" }, assertCapability, readCookieSession,
      isLiveAdmin: async () => false,
      createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
    });
    await Promise.all([operation.authorize(), operation.authorize()]);
    return c.json({ ok: true });
  });

  const response = await app.request("/capability");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(assertCapability).toHaveBeenCalledExactlyOnceWith("cms");
  expect(readCookieSession).not.toHaveBeenCalled();
});

test("admission is one snapshot while live session and header capabilities observe login then deletion", async () => {
  const session: CookieSession = {
    kind: "cookie", id: "fresh", userId: "reader", createdAt: 0, expiresAt: 60_000, teams: [],
    user: { id: "reader", email: "reader@example.test", firstName: null, lastName: null, avatar: null,
      role: "user", emailVerified: true, emailVerifiedAt: null, preferredLocale: null,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
  const readCookieSession = vi.fn(async ({ headers }: { headers: Headers }) => headers.get("cookie")?.includes("session=fresh") ? session : null);
  const capability = vi.fn(async () => {
    expect((await readRequestTransportHeaders()).get("cookie")).toBe("");
    expect(getScopedCookieSessionReader()).toBeTypeOf("function");
  });
  const app = new Hono<ApiEnv>();
  app.post("/live", async (c) => {
    const operation = await createHttpOperationContext({ c, policy: { auth: "none", serverAction: "fixture", capability: "cms" }, assertCapability: capability,
      readCookieSession, isLiveAdmin: async () => false, createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }) });
    return runWithHttpOperation({ operation, method: "POST", run: async () => {
      await operation.authorize();
      expect(await operation.getOptionalUserId?.()).toBeUndefined();
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "session=fresh; Path=/" }));
      expect(await getScopedCookieSessionReader()?.()).toBe(session);
      expect(await operation.getOptionalUserId?.()).toBeUndefined();
      await operation.authorize();
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "session=; Max-Age=0; Path=/" }));
      expect(await getScopedCookieSessionReader()?.()).toBeNull();
      return c.json({ cookie: (await readRequestTransportHeaders()).get("cookie") });
    } });
  });
  const response = await app.request("/live", { method: "POST", headers: { cookie: "" } });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ cookie: "" });
  expect(response.headers.getSetCookie()).toHaveLength(2);
  expect(capability).toHaveBeenCalledTimes(1);
  expect(readCookieSession).toHaveBeenCalledTimes(3);
});
