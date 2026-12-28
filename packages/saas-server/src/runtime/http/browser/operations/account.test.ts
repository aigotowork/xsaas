/** @aiPurpose Preserve private self-session detail while refusing native identity, credential and raw UA disclosure. */
import { call } from "@orpc/server";
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { accountContract } from "@xsaas/saas-server/contracts/browser/account.ts";
import { projectBrowserHttpPolicy } from "@xsaas/saas-server/contracts/browser-http.ts";
import type { SessionWithMeta } from "@xsaas/saas-server/contracts/types.ts";
import type { AccountSessions, SelfSessionView } from "@xsaas/saas-server/modules/account/index.ts";
import type { ApiKeyService } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { OAuthService } from "@xsaas/saas-server/modules/oauth/index.ts";
import { accountRouter } from "./account";

vi.mock("server-only", () => ({}));

test("self-session inspection requires cookie admission and a user settings quota", () => {
  expect(projectBrowserHttpPolicy(accountContract.getMySessions["~orpc"].meta)).toMatchObject({
    auth: "session", rateLimit: "SETTINGS", rateLimitKey: "user",
    http: { rejectAuthorization: true, sameOrigin: "required", cacheControl: "private, no-store" },
  });
});

test("refused operation admission never reaches the native account reader", async () => {
  const context = contextFixture();
  context.operation.authorize.mockRejectedValue(new Error("cookie admission refused"));

  await expect(call(accountRouter.getMySessions, undefined, { context })).rejects.toThrow("cookie admission refused");
  expect(context.account.sessions.getUserSessions).not.toHaveBeenCalled();
});

test("preserves known native UA versions and device detail without exposing other session fields", async () => {
  const context = contextFixture();
  const result = await call(accountRouter.getMySessions, undefined, { context });
  const expected: SelfSessionView = {
    id: "self-session", createdAt: 1_000, expiresAt: 61_000, isCurrentSession: true,
    authenticationType: "password", country: "GB", city: "London",
    parsedUserAgent: {
      browser: { name: "Native Browser", version: "125.4.2", major: "125" },
      device: { type: "mobile", vendor: "Native Vendor", model: "Native Model" },
      os: { name: "Native OS", version: "17.4" },
    },
  };

  expect(result).toEqual([expected]);
  expect(context.operation.authorize).toHaveBeenCalledOnce();
  expect(context.account.sessions.getUserSessions).toHaveBeenCalledExactlyOnceWith();
  expect(JSON.stringify(result)).not.toContain("private-sentinel");
});

test("keeps absent native metadata absent without fabricating UA or location values", async () => {
  const context = contextFixture();
  const session = nativeSession();
  delete session.parsedUserAgent;
  delete session.authenticationType;
  delete session.country;
  delete session.city;
  context.account.sessions.getUserSessions.mockResolvedValue([session]);

  const [result] = await call(accountRouter.getMySessions, undefined, { context });

  expect(result).toMatchObject({ id: session.id, createdAt: session.createdAt, expiresAt: session.expiresAt });
  expect(result.parsedUserAgent).toBeUndefined();
  expect(result.authenticationType).toBeUndefined();
  expect(result.country).toBeUndefined();
  expect(result.city).toBeUndefined();
});

test("retains partially known parsed UA fields without substituting display copy", async () => {
  const context = contextFixture();
  const session = nativeSession();
  session.parsedUserAgent = { ua: "private-sentinel-raw", browser: { name: "Known Browser" }, device: {}, os: {}, engine: {} };
  context.account.sessions.getUserSessions.mockResolvedValue([session]);

  const [result] = await call(accountRouter.getMySessions, undefined, { context });

  expect(result.parsedUserAgent).toEqual({
    browser: { name: "Known Browser", version: undefined, major: undefined },
    device: { type: undefined, vendor: undefined, model: undefined },
    os: { name: undefined, version: undefined },
  });
});

test("returns empty native results and propagates reader failures without a second read", async () => {
  const context = contextFixture();
  context.account.sessions.getUserSessions.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("native reader unavailable"));

  await expect(call(accountRouter.getMySessions, undefined, { context })).resolves.toEqual([]);
  await expect(call(accountRouter.getMySessions, undefined, { context })).rejects.toThrow("native reader unavailable");
  expect(context.account.sessions.getUserSessions).toHaveBeenCalledTimes(2);
});

function contextFixture() {
  return {
    operation: {
      authorize: vi.fn(async () => null),
      getLocale: async () => DEFAULT_LOCALE,
      getAnalyticsAttribution: async () => ({ sourceSurface: "system" as const, contextId: null }),
    },
    account: { sessions: { getUserSessions: vi.fn<AccountSessions["getUserSessions"]>(async () => [nativeSession()]) } },
    apiKeys: { listUserApiKeys: vi.fn<ApiKeyService["listUserApiKeys"]>() },
    apiKeyFeatureState: "disabled" as const,
    oauth: {
      listConnectedApps: vi.fn<OAuthService["listConnectedApps"]>(),
      revokeConnectedApp: vi.fn<OAuthService["revokeConnectedApp"]>(),
    },
  };
}

function nativeSession(): SessionWithMeta {
  return Object.assign({
    id: "self-session", userId: "private-sentinel-owner", createdAt: 1_000, expiresAt: 61_000,
    expiration: new Date(61_000), isCurrentSession: true, authenticationType: "password",
    country: "GB", city: "London", continent: "private-sentinel-continent", ip: "private-sentinel-ip",
    selectedTeam: "private-sentinel-workspace", teams: [], userAgent: "private-sentinel-raw",
    user: {
      id: "private-sentinel-owner", email: "private-sentinel@example.test", firstName: null, lastName: null,
      role: ROLES_ENUM.USER, emailVerified: true, emailVerifiedAt: new Date(0), avatar: null,
      preferredLocale: null, createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null,
    },
    parsedUserAgent: {
      ua: "private-sentinel-parsed-raw",
      browser: Object.assign({ name: "Native Browser", version: "125.4.2", major: "125" }, { credential: "private-sentinel-browser" }),
      device: Object.assign({ type: "mobile", vendor: "Native Vendor", model: "Native Model" }, { credential: "private-sentinel-device" }),
      os: Object.assign({ name: "Native OS", version: "17.4" }, { credential: "private-sentinel-os" }),
      engine: { name: "private-sentinel-engine", version: "private-sentinel-engine-version" },
    },
  }, { token: "private-sentinel-token" });
}
