/** @aiPurpose Verify service delegation, fail-closed UI feature state and post-commit delivery. */
import { beforeEach, expect, test, vi } from "vitest";

const { createApiKeyFromInput, updateApiKeyScopes, revokeApiKey, listUserApiKeys, getApiKeyFeatureState, getUserSessions } = vi.hoisted(() => ({
  createApiKeyFromInput: vi.fn(), updateApiKeyScopes: vi.fn(), revokeApiKey: vi.fn(), listUserApiKeys: vi.fn(), getApiKeyFeatureState: vi.fn(), getUserSessions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", async () => {
  const { createSafeActionClient } = await import("next-safe-action");
  const { z } = await import("zod");
  return { actionClient: createSafeActionClient({
    defineMetadataSchema: () => z.object({ actionName: z.string() }),
    handleServerError: () => ({ code: "FIXTURE_FAILURE", message: "Fixture failure" }),
  }) };
});
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({ RATE_LIMITS: { SETTINGS: {} }, consumeRateLimit: vi.fn(async () => null) }));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  requireCookieSession: vi.fn(async () => ({ userId: "user-fixture" })),
  requireVerifiedEmail: vi.fn(async () => ({ userId: "user-fixture" })),
}));
vi.mock("@xsaas/saas-vinext/i18n/server.ts", () => ({ getLocale: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/analytics/index.ts", () => ({ createApplicationAnalytics: () => ({ request: { readAccountWorkspaceAttribution: vi.fn() } }) }));
vi.mock("@xsaas/saas-server/composition/identity/index.ts", () => ({
  createApplicationAccountService: vi.fn(() => ({ sessions: { getUserSessions } })),
  createApplicationApiKeyService: vi.fn(() => ({ createApiKeyFromInput, updateApiKeyScopes, revokeApiKey, listUserApiKeys, listTeamApiKeys: vi.fn() })),
}));
vi.mock("@xsaas/saas-server/composition/identity/api-key-availability.ts", () => ({ getApplicationApiKeyFeatureAvailability: getApiKeyFeatureState }));
vi.mock("@xsaas/saas-server/composition/identity/oauth.ts", () => ({ createApplicationOAuthService: vi.fn(() => ({ listConnectedApps: vi.fn(), revokeConnectedApp: vi.fn() })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { createApplicationAccountService, createApplicationApiKeyService } from "@xsaas/saas-server/composition/identity/index.ts";
import { createApplicationOAuthService } from "@xsaas/saas-server/composition/identity/oauth.ts";
import { createApiKeyAction, updateApiKeyAction, revokeApiKeyAction } from "@xsaas/app/generated/actions/api-keys.ts";
import { getApiKeysAction } from "@xsaas/app/generated/actions/account.ts";
import { requireCookieSession, requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

const key = {
  id: "key-fixture", name: "Tool fixture", scopes: ["members:read"] as const,
  teamId: "team-fixture", keyPrefix: "fixture_", last4: "1234", createdAt: new Date(), expiresAt: null, lastUsedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listUserApiKeys).mockResolvedValue([{ ...key, scopes: ["members:read"] }]);
});

test("create returns its public DTO and one-time secret without depending on server page refresh", async () => {
  const created = { key: { ...key, scopes: ["members:read"] as ["members:read"] }, secret: "ephemeral-fixture" };
  vi.mocked(createApiKeyFromInput).mockResolvedValue(created);
  vi.mocked(revalidatePath).mockImplementation(() => { throw new Error("Refresh unavailable"); });
  const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const input = { name: key.name, scopes: ["members:read"] as ["members:read"], teamId: key.teamId, expiresInDays: 90 };
    const result = await createApiKeyAction({ body: input });
    expect(createApiKeyFromInput).toHaveBeenCalledWith(input);
    expect(result.data).toEqual({ ...created, key: { ...created.key, createdAt: created.key.createdAt.toISOString() } });
    expect(requireCookieSession).toHaveBeenCalledTimes(1);
    expect(requireVerifiedEmail).toHaveBeenCalledTimes(1);
    expect(consumeRateLimit).toHaveBeenCalledTimes(1);
    expect(consumeRateLimit).toHaveBeenCalledWith(expect.objectContaining({ userIdentifier: "user-fixture" }));
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(errorLog.mock.calls.flat().join(" ")).not.toContain(created.secret);
  } finally {
    errorLog.mockRestore();
  }
});

test("update replaces scopes through the shared service and returns native ISO dates", async () => {
  vi.mocked(updateApiKeyScopes).mockResolvedValue({ ...key, scopes: ["members:write"] });
  const input = { keyId: key.id, scopes: ["members:write"] as ["members:write"] };
  const result = await updateApiKeyAction({ params: { keyId: input.keyId }, body: { scopes: input.scopes } });
  expect(updateApiKeyScopes).toHaveBeenCalledWith(input);
  expect(result.data?.scopes).toEqual(input.scopes);
  expect(result.data?.createdAt).toBe(key.createdAt.toISOString());
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("revoke does not turn a service failure into success", async () => {
  vi.mocked(revokeApiKey).mockRejectedValue(new Error("Mutation failed"));
  const result = await revokeApiKeyAction({ params: { keyId: key.id } });
  expect(revokeApiKey).toHaveBeenCalledWith({ keyId: key.id });
  expect(result.data).toBeUndefined();
  expect(result.serverError).toBeDefined();
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("unavailable feature state preserves metadata while preventing grant changes", async () => {
  getApiKeyFeatureState.mockResolvedValue("unavailable");
  const result = await getApiKeysAction();
  expect(result.data).toEqual({ apiKeys: [{ ...key, scopes: ["members:read"] }], featureState: "unavailable" });
  expect(result.serverError).toBeUndefined();
  expect(createApplicationAccountService).toHaveBeenCalledOnce();
  expect(getApiKeyFeatureState).toHaveBeenCalledOnce();
  expect(listUserApiKeys).toHaveBeenCalledTimes(1);
  expect(getUserSessions).not.toHaveBeenCalled();
  expect(createApiKeyFromInput).not.toHaveBeenCalled();
  expect(updateApiKeyScopes).not.toHaveBeenCalled();
  expect(revokeApiKey).not.toHaveBeenCalled();
});

test("generated context awaits feature availability before dispatching the account handler", async () => {
  const entered = Promise.withResolvers<void>();
  const availability = Promise.withResolvers<"unavailable">();
  const events: string[] = [];
  const apiKeys = [{ ...key, scopes: [...key.scopes] }];
  getApiKeyFeatureState.mockImplementationOnce(async () => {
    entered.resolve();
    const state = await availability.promise;
    events.push("provider resolved");
    return state;
  });
  listUserApiKeys.mockImplementationOnce(() => {
    events.push("handler");
    return Promise.resolve(apiKeys);
  });

  const pending = getApiKeysAction();
  await Promise.race([entered.promise, pending]);
  const readsBeforeResolution = listUserApiKeys.mock.calls.length;
  availability.resolve("unavailable");
  const result = await pending;

  expect(readsBeforeResolution).toBe(0);
  expect(events).toEqual(["provider resolved", "handler"]);
  expect(getApiKeyFeatureState).toHaveBeenCalledOnce();
  expect(listUserApiKeys).toHaveBeenCalledOnce();
  expect(createApplicationAccountService).toHaveBeenCalledOnce();
  expect(getUserSessions).not.toHaveBeenCalled();
  expect(result.data).toEqual({ apiKeys, featureState: "unavailable" });
  expect(result.serverError).toBeUndefined();
});

test("a rejected feature availability provider never dispatches the account handler", async () => {
  getApiKeyFeatureState.mockRejectedValueOnce(new Error("Feature availability unavailable"));

  const result = await getApiKeysAction();

  expect(result.data).toBeUndefined();
  expect(result.serverError).toEqual({ code: "FIXTURE_FAILURE", message: "Fixture failure" });
  expect(requireCookieSession).toHaveBeenCalledOnce();
  expect(requireVerifiedEmail).toHaveBeenCalledOnce();
  expect(createApplicationAccountService).toHaveBeenCalledOnce();
  expect(createApplicationApiKeyService).toHaveBeenCalledOnce();
  expect(getApiKeyFeatureState).toHaveBeenCalledOnce();
  expect(createApplicationOAuthService).not.toHaveBeenCalled();
  expect(listUserApiKeys).not.toHaveBeenCalled();
  expect(getUserSessions).not.toHaveBeenCalled();
});

test("generated context providers are not acquired when cookie admission refuses", async () => {
  vi.mocked(requireCookieSession).mockRejectedValueOnce(new Error("Cookie admission refused"));

  const result = await getApiKeysAction();

  expect(result.data).toBeUndefined();
  expect(result.serverError).toEqual({ code: "FIXTURE_FAILURE", message: "Fixture failure" });
  expect(requireCookieSession).toHaveBeenCalledOnce();
  expect(requireVerifiedEmail).not.toHaveBeenCalled();
  expect(createApplicationAccountService).not.toHaveBeenCalled();
  expect(createApplicationApiKeyService).not.toHaveBeenCalled();
  expect(getApiKeyFeatureState).not.toHaveBeenCalled();
  expect(createApplicationOAuthService).not.toHaveBeenCalled();
  expect(listUserApiKeys).not.toHaveBeenCalled();
  expect(getUserSessions).not.toHaveBeenCalled();
});

test("metadata read failure stays an error rather than an empty key list", async () => {
  getApiKeyFeatureState.mockResolvedValue("unavailable");
  vi.mocked(listUserApiKeys).mockRejectedValue(new Error("List unavailable"));
  const result = await getApiKeysAction();
  expect(result.data).toBeUndefined();
  expect(result.serverError).toBeDefined();
  expect(createApplicationAccountService).toHaveBeenCalledOnce();
  expect(getApiKeyFeatureState).toHaveBeenCalledOnce();
  expect(listUserApiKeys).toHaveBeenCalledOnce();
  expect(getUserSessions).not.toHaveBeenCalled();
});
