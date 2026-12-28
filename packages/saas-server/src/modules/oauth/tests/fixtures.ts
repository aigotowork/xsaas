import { vi } from "vitest";
import { createOAuthService, type OAuthProvider, type OAuthServiceDependencies } from "../index";
import { type OAuthAppRepo } from "@xsaas/saas-server/modules/oauth/repository/index.ts";

export const NOW = new Date("2026-11-02T12:00:00Z");

export function createOAuthFixture() {
  const repo = {
    correctLegacyCimdOAuthAppSources: vi.fn<OAuthAppRepo["correctLegacyCimdOAuthAppSources"]>().mockResolvedValue(undefined),
    upsertOAuthApp: vi.fn<OAuthAppRepo["upsertOAuthApp"]>().mockResolvedValue(undefined),
    getOAuthAppByClientId: vi.fn<OAuthAppRepo["getOAuthAppByClientId"]>().mockResolvedValue(null),
    getOAuthAppsByClientIds: vi.fn<OAuthAppRepo["getOAuthAppsByClientIds"]>().mockResolvedValue(new Map()),
    listOAuthApps: vi.fn<OAuthAppRepo["listOAuthApps"]>().mockResolvedValue({ apps: [], totalCount: 0 }),
    setOAuthAppVerified: vi.fn<OAuthAppRepo["setOAuthAppVerified"]>().mockResolvedValue(null),
    deleteOAuthApp: vi.fn<OAuthAppRepo["deleteOAuthApp"]>().mockResolvedValue(undefined),
    listOAuthAppsDueForRenewal: vi.fn<OAuthAppRepo["listOAuthAppsDueForRenewal"]>().mockResolvedValue([]),
    listExpiredUnverifiedDcrOAuthApps: vi.fn<OAuthAppRepo["listExpiredUnverifiedDcrOAuthApps"]>().mockResolvedValue([]),
    deleteUnverifiedDcrOAuthApps: vi.fn<OAuthAppRepo["deleteUnverifiedDcrOAuthApps"]>().mockResolvedValue(0),
    listExpiredUnverifiedCimdOAuthApps: vi.fn<OAuthAppRepo["listExpiredUnverifiedCimdOAuthApps"]>().mockResolvedValue([]),
    deleteExpiredUnverifiedCimdOAuthApps: vi.fn<OAuthAppRepo["deleteExpiredUnverifiedCimdOAuthApps"]>().mockResolvedValue(0),
    markOAuthAppsRenewalAttempted: vi.fn<OAuthAppRepo["markOAuthAppsRenewalAttempted"]>().mockResolvedValue(undefined),
  } satisfies OAuthAppRepo;
  const provider = {
    parseAuthRequest: vi.fn<OAuthProvider["parseAuthRequest"]>(),
    lookupClient: vi.fn<OAuthProvider["lookupClient"]>().mockResolvedValue(null),
    listUserGrants: vi.fn<OAuthProvider["listUserGrants"]>().mockResolvedValue({ items: [] }),
    revokeGrant: vi.fn<OAuthProvider["revokeGrant"]>().mockResolvedValue(undefined),
    completeAuthorization: vi.fn<OAuthProvider["completeAuthorization"]>().mockResolvedValue({ redirectTo: "https://client.example/callback?code=issued" }),
    renewClient: vi.fn<OAuthProvider["renewClient"]>().mockResolvedValue(true),
    deleteClient: vi.fn<OAuthProvider["deleteClient"]>().mockResolvedValue(undefined),
    purgeExpiredData: vi.fn<OAuthProvider["purgeExpiredData"]>().mockResolvedValue({ done: false }),
  } satisfies OAuthProvider;
  const access = { requireVerifiedUser: vi.fn().mockResolvedValue("owner") };
  const deleteGrantCache = vi.fn<OAuthServiceDependencies["deleteGrantCache"]>().mockResolvedValue(undefined);
  const now = vi.fn(() => NOW);
  const dependencies = { provider, repo, access, deleteGrantCache, now, authorizeUrl: "https://server.example/oauth/authorize" } satisfies OAuthServiceDependencies;
  return { provider, repo, access, deleteGrantCache, now, dependencies, service: createOAuthService(dependencies) };
}
