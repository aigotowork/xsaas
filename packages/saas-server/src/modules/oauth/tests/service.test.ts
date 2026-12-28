import { afterEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { MAX_OAUTH_GRANTS_PER_USER, OAUTH_CLIENT_RENEWAL_INTERVAL_SECONDS } from "@xsaas/app/config/constants.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { OAuthAppSummary, OAuthAuthorizationRequest } from "../index";
import { createOAuthFixture, NOW } from "./fixtures";

afterEach(() => vi.restoreAllMocks());

function request(): OAuthAuthorizationRequest {
  return { responseType: "code", clientId: "client", redirectUri: "https://client.example/callback", scope: [API_SCOPE_NAMES[0]], state: "original-state", codeChallenge: "original-challenge", codeChallengeMethod: "S256", resource: ["https://api.example"], issuer: "https://server.example" };
}

function mirror(clientId: string): OAuthAppSummary {
  return { id: clientId, clientId, name: null, logoUri: null, redirectUris: [], registrationSource: "dcr", verifiedAt: NOW, lastRenewedAt: null, createdAt: NOW, updatedAt: NOW };
}

test("separate instances retain their own access, provider, mirror and clock", async () => {
  const first = createOAuthFixture();
  const second = createOAuthFixture();
  first.access.requireVerifiedUser.mockResolvedValue("first");
  second.access.requireVerifiedUser.mockResolvedValue("second");
  await first.service.listConnectedApps();
  await second.service.listConnectedApps();
  expect(first.provider.listUserGrants).toHaveBeenCalledWith({ userId: "first", limit: 100, cursor: undefined });
  expect(second.provider.listUserGrants).toHaveBeenCalledWith({ userId: "second", limit: 100, cursor: undefined });
  await first.service.renewVerifiedOAuthClients();
  expect(first.repo.listOAuthAppsDueForRenewal).toHaveBeenCalledWith(expect.objectContaining({ dueBefore: new Date(NOW.getTime() - OAUTH_CLIENT_RENEWAL_INTERVAL_SECONDS * 1000) }));
  expect(second.now).not.toHaveBeenCalled();
});

test("the access guard fails before a provider read", async () => {
  const f = createOAuthFixture();
  f.access.requireVerifiedUser.mockRejectedValue(new Error("unverified"));
  await expect(f.service.listConnectedApps()).rejects.toThrow("unverified");
  expect(f.provider.listUserGrants).not.toHaveBeenCalled();
});

test("approval preserves the parsed PKCE/resource/issuer request and original trusted time before bounded cleanup", async () => {
  const f = createOAuthFixture();
  const parsed = request();
  f.provider.parseAuthRequest.mockResolvedValue(parsed);
  f.provider.lookupClient.mockResolvedValue({ clientId: "client", clientName: "Approved name", redirectUris: [parsed.redirectUri], tokenEndpointAuthMethod: "none" });
  f.provider.listUserGrants.mockResolvedValue({ items: Array.from({ length: MAX_OAUTH_GRANTS_PER_USER }, (_, i) => ({ id: `grant-${i}`, clientId: `old-${i}`, scope: [API_SCOPE_NAMES[0]], metadata: { createdAt: i }, createdAt: 999 })) });
  const order: string[] = [];
  f.provider.completeAuthorization.mockImplementation(async (input) => {
    expect(input.request).toBe(parsed);
    expect(input.metadata).toEqual({ createdAt: NOW.getTime(), clientNameAtConsent: "Approved name" });
    expect(input.props.userId).toBe("original-user");
    order.push("mint");
    return { redirectTo: "issued" };
  });
  f.provider.revokeGrant.mockImplementation(async (input) => {
    expect(input).toEqual({ grantId: "grant-0", userId: "original-user" });
    order.push("revoke");
    throw new Error("cleanup fault");
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const consent = await f.service.resolveConsentRequest({ authQuery: "client_id=client" });
  await expect(f.service.approveConsent({ consent, userId: "original-user" })).resolves.toEqual({ redirectTo: "issued" });
  expect(order).toEqual(["mint", "revoke"]);
});

test("a failed mint never revokes the grants it would replace", async () => {
  const f = createOAuthFixture();
  f.provider.parseAuthRequest.mockResolvedValue(request());
  f.provider.lookupClient.mockResolvedValue({ clientId: "client", redirectUris: [], tokenEndpointAuthMethod: "none" });
  f.provider.listUserGrants.mockResolvedValue({ items: [{ id: "old", clientId: "client", scope: [], metadata: null, createdAt: 1 }] });
  f.provider.completeAuthorization.mockRejectedValue(new Error("mint failed"));
  const consent = await f.service.resolveConsentRequest({ authQuery: "q" });
  await expect(f.service.approveConsent({ consent, userId: "owner" })).rejects.toThrow("mint failed");
  expect(f.provider.revokeGrant).not.toHaveBeenCalled();
});

test("revoke invalidates the cache only after provider success", async () => {
  const f = createOAuthFixture();
  f.provider.revokeGrant.mockRejectedValueOnce(new Error("provider unavailable"));
  await expect(f.service.revokeConnectedAppForUser({ grantId: "grant", userId: "owner" })).rejects.toThrow();
  expect(f.deleteGrantCache).not.toHaveBeenCalled();
  await f.service.revokeConnectedAppForUser({ grantId: "grant", userId: "owner" });
  expect(f.deleteGrantCache).toHaveBeenCalledWith({ grantId: "grant" });
});

test("demotion revokes only internal grants and bounds provider writes", async () => {
  const f = createOAuthFixture();
  f.provider.listUserGrants.mockResolvedValue({ items: Array.from({ length: 60 }, (_, i) => ({ id: String(i), clientId: String(i), scope: i === 0 ? [API_SCOPE_NAMES[0]] : [ADMIN_SCOPE_NAMES[0]], metadata: null, createdAt: i })) });
  let active = 0;
  let peak = 0;
  f.provider.revokeGrant.mockImplementation(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active -= 1;
  });
  await expect(f.service.revokeInternalOAuthGrantsForUser({ userId: "demoted" })).resolves.toBe(59);
  expect(f.provider.revokeGrant).not.toHaveBeenCalledWith({ grantId: "0", userId: "demoted" });
  expect(peak).toBeLessThanOrEqual(5);
});

test("renewal stamps attempted missing/failed clients, and corrects legacy CIMD before touching the provider", async () => {
  const f = createOAuthFixture();
  const cimd = "https://client.example/metadata";
  f.repo.listOAuthAppsDueForRenewal.mockResolvedValue([mirror(cimd), mirror("missing"), mirror("failed")]);
  f.provider.renewClient.mockImplementation(async (clientId) => {
    if (clientId === "failed") {
      throw new Error("KV fault");
    }
    return false;
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  await expect(f.service.renewVerifiedOAuthClients()).resolves.toEqual({ renewed: 0, missing: 1, failed: 1 });
  expect(f.repo.correctLegacyCimdOAuthAppSources).toHaveBeenCalledWith([cimd]);
  expect(f.provider.renewClient).not.toHaveBeenCalledWith(cimd);
  expect(f.repo.markOAuthAppsRenewalAttempted).toHaveBeenCalledWith(["missing", "failed"]);
});

test("an uncertain provider lookup never proves a DCR mirror safe to delete", async () => {
  const f = createOAuthFixture();
  f.repo.listExpiredUnverifiedDcrOAuthApps.mockResolvedValue([mirror("candidate")]);
  f.provider.lookupClient.mockRejectedValue(new Error("unreadable"));
  await expect(f.service.purgeExpiredOAuthData()).rejects.toThrow("unreadable");
  expect(f.repo.deleteUnverifiedDcrOAuthApps).not.toHaveBeenCalled();
});

test("failed provider cascade retains an admin mirror for retry", async () => {
  const f = createOAuthFixture();
  f.provider.deleteClient.mockRejectedValue(new Error("cascade failed"));
  await expect(f.service.deleteOAuthApp({ clientId: "client" })).rejects.toThrow();
  expect(f.repo.deleteOAuthApp).not.toHaveBeenCalled();
});

test("a pathological grant listing remains page-bounded and retains consent identity after client expiry", async () => {
  const f = createOAuthFixture();
  f.provider.listUserGrants.mockResolvedValue({ items: [{ id: "g", clientId: "expired", scope: [], metadata: { createdAt: 123, clientNameAtConsent: "Original approval" }, createdAt: 999 }], cursor: "more" });
  const apps = await f.service.listConnectedAppsForUser({ userId: "owner" });
  expect(f.provider.listUserGrants).toHaveBeenCalledTimes(5);
  expect(f.repo.getOAuthAppsByClientIds).toHaveBeenCalledTimes(1);
  expect(apps[0]).toMatchObject({ name: "Original approval", grantedAt: 123 });
  expect(f.provider.lookupClient).not.toHaveBeenCalled();
});
