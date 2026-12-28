/** @aiPurpose Pin administration admission, native serialization and preserved screen read semantics. */
import { call } from "@orpc/server";
import { Hono } from "hono";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { cmsConfig, cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { adminConsoleReadsContract } from "@xsaas/saas-server/contracts/browser/admin-console-reads.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { AdminUserDetail } from "@xsaas/saas-server/modules/account/administration/contracts.ts";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { AdminDirectoryBasis, PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { resolveDirectorySeo, type SeoContext } from "@xsaas/saas-server/modules/seo/policy/index.ts";
import { createSeoCheckService } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import { SEO_CHECK_ADMIN_LIMITS } from "@xsaas/saas-server/modules/seo/checks/contracts.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { createBrowserHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/browser-operation.ts";
import type { HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { createBrowserRpcRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/browser-rpc-routes.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { createBrowserRpcClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";
import { adminConsoleReadsRouter, type AdminConsoleReadCapabilities, type AdminConsoleReadContext } from "./console-read-procedures";

const capabilityGate = vi.hoisted(() => ({ assert: vi.fn<() => void>() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/cms/cms-capability.ts", () => ({ assertCmsEnabled: capabilityGate.assert }));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));
vi.mock("@xsaas/saas-cloudflare/observability/operation.ts", () => ({
  OPERATION_ATTRIBUTES: { outcome: "outcome" },
  recordOperationError: vi.fn(),
  withOperationSpan: <T>({ run }: { run: (span: { isTraced: false; setAttribute(): void }) => Promise<T> }) => run({ isTraced: false, setAttribute() {} }),
}));

const CAPTURED_AT = new Date("2026-06-01T12:00:00.000Z");
const ORIGIN = "https://console.example.test";

beforeEach(() => {
  capabilityGate.assert.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

test("every console read requires administration and CMS reads retain their capability gate", () => {
  for (const [name, contract] of Object.entries(adminConsoleReadsContract)) {
    expect(contract["~orpc"].meta.auth).toBe("admin");
    expect(contract["~orpc"].meta.serverAction).toBe("admin-console-reads");
    expect(contract["~orpc"].meta.capability).toBe(name.startsWith("getAdminCms") ? "cms" : undefined);
  }
});

test("failed administration never dispatches the user reader", async () => {
  const context = contextFixture();
  context.operation.authorize.mockRejectedValue(new Error("administration required"));
  await expect(call(adminConsoleReadsRouter.getAdminUserDetail, { userId: "target" }, { context })).rejects.toThrow("administration required");
  expect(context.consoleReads.users.getAdminUserDetail).not.toHaveBeenCalled();
});

test("CMS disabled refuses before administrator lookup or CMS reads", async () => {
  const context = contextFixture();
  capabilityGate.assert.mockImplementation(() => {
    throw new Error("CMS disabled");
  });
  const authorizeAdmin = vi.fn(async () => ({ userId: "staff" }));
  const operation = createOperationContext({ policy: adminConsoleReadsContract.getAdminCmsTagLocaleCoverage["~orpc"].meta, clientIp: null, authorizeAdmin, assertCapability: () => assertCmsEnabled() });
  await expect(call(adminConsoleReadsRouter.getAdminCmsTagLocaleCoverage, undefined, { context: { ...context, operation } })).rejects.toThrow("CMS disabled");
  expect(capabilityGate.assert).toHaveBeenCalledOnce();
  expect(authorizeAdmin).not.toHaveBeenCalled();
  expect(context.consoleReads.cms.tags.getCmsTagLocaleCoverage).not.toHaveBeenCalled();
});

test("oversized identifiers and invalid native query windows never reach stores", async () => {
  const context = contextFixture();
  await expect(call(adminConsoleReadsRouter.getAdminUserDetail, { userId: "x".repeat(ID_MAX_LENGTH + 1) }, { context })).rejects.toThrow();
  await expect(call(adminConsoleReadsRouter.getAdminCustomerApiKeys, { page: -1 }, { context })).rejects.toThrow();
  await expect(call(adminConsoleReadsRouter.getAdminSeoDirectory, { query: { page: 0 } }, { context })).rejects.toThrow();
  expect(context.consoleReads.users.getAdminUserDetail).not.toHaveBeenCalled();
  expect(context.consoleReads.apiKeys.getAdminCustomerApiKeys).not.toHaveBeenCalled();
  expect(context.consoleReads.seo.directory).not.toHaveBeenCalled();
});

test("authentication methods and diagnostics use authoritative passkeys and email", async () => {
  const context = contextFixture();
  const user = userFixture();
  context.consoleReads.users.getAdminUserDetail.mockResolvedValue(user);
  context.consoleReads.nativeIdentity.getAuthenticationMethods.mockResolvedValue([]);
  context.consoleReads.nativeIdentity.getDiagnostics.mockResolvedValue({ events: [], emails: [], eventsTruncated: false, emailsTruncated: false, capturedAt: CAPTURED_AT });
  const request = { userId: user.id, passkeyCount: 999, email: "untrusted@example.test" };
  await call(adminConsoleReadsRouter.getAdminUserAuthenticationMethods, request, { context });
  expect(context.consoleReads.nativeIdentity.getAuthenticationMethods).toHaveBeenCalledExactlyOnceWith({ userId: user.id, passkeyCount: user.passkeys.length });
  await call(adminConsoleReadsRouter.getAdminUserIdentityDiagnostics, request, { context });
  expect(context.consoleReads.nativeIdentity.getDiagnostics).toHaveBeenCalledExactlyOnceWith({ userId: user.id, email: user.email });
  expect(context.consoleReads.users.getAdminUserDetail).toHaveBeenCalledTimes(2);
});

test("team sections retain independent native truncation facts", async () => {
  const context = contextFixture();
  const members = { items: [], hasMore: true };
  const invitations = { items: [], hasMore: false };
  const apiKeys = { items: [], hasMore: true };
  context.consoleReads.teams.listTeamMembers.mockResolvedValue(members);
  context.consoleReads.teams.listTeamInvitations.mockResolvedValue(invitations);
  context.consoleReads.teams.listTeamApiKeys.mockResolvedValue(apiKeys);
  expect(await call(adminConsoleReadsRouter.getAdminTeamSections, { teamId: "workspace" }, { context })).toEqual({ members, invitations, apiKeys });
  expect(context.consoleReads.teams.listTeamMembers).toHaveBeenCalledExactlyOnceWith({ teamId: "workspace" });
  expect(context.consoleReads.teams.listTeamInvitations).toHaveBeenCalledExactlyOnceWith({ teamId: "workspace" });
  expect(context.consoleReads.teams.listTeamApiKeys).toHaveBeenCalledExactlyOnceWith({ teamId: "workspace" });
});

test("disabled key admission still shows safe administrator credentials and readiness", async () => {
  const context = contextFixture();
  context.consoleReads.apiKeys.listAdminApiKeys.mockResolvedValue([]);
  context.consoleReads.oauthGrants.listAdminOAuthGrants.mockResolvedValue([]);
  context.consoleReads.apiKeys.getAdminApiKeyFeatureState.mockResolvedValue("disabled");
  const result = await call(adminConsoleReadsRouter.getAdminApiAccess, undefined, { context });
  expect(result).toEqual({ keys: [], grants: [], featureState: "disabled", ...context.consoleReads.apiPresentation });
});

test("configuration remains available without override stores or raw secret values", async () => {
  const context = contextFixture();
  const secret = "private-runtime-value-must-not-reach-console";
  const diagnostics = resolveConfigDiagnostics({ environment: { AUTH_SECRET: secret, CLOUDFLARE_API_TOKEN: secret, STRIPE_SECRET_KEY: secret } });
  context.consoleReads.config.diagnostics.mockReturnValue(diagnostics);
  context.consoleReads.resources.get.mockReturnValue([]);
  const initial = await call(adminConsoleReadsRouter.getAdminConfig, {}, { context });
  expect(initial).toEqual({ diagnostics, resources: [], features: null, history: [] });
  expect(context.consoleReads.config.features).not.toHaveBeenCalled();
  expect(context.consoleReads.config.history).not.toHaveBeenCalled();
  context.consoleReads.config.features.mockRejectedValue(new Error("override store unavailable"));
  context.consoleReads.config.history.mockResolvedValue([]);
  const recovered = await call(adminConsoleReadsRouter.getAdminConfig, { includeOverrides: true }, { context });
  expect(recovered).toEqual(initial);
  expect(JSON.stringify(recovered)).not.toContain(secret);
});

test("resource reads contact Stripe only when identity discovery is requested", async () => {
  const context = contextFixture();
  context.consoleReads.resources.get.mockReturnValue([]);
  context.consoleReads.resources.withStripeIdentity.mockResolvedValue([]);
  await call(adminConsoleReadsRouter.getAdminResources, {}, { context });
  expect(context.consoleReads.resources.withStripeIdentity).not.toHaveBeenCalled();
  await call(adminConsoleReadsRouter.getAdminResources, { resolveStripeIdentity: true }, { context });
  expect(context.consoleReads.resources.get).toHaveBeenCalledOnce();
  expect(context.consoleReads.resources.withStripeIdentity).toHaveBeenCalledOnce();
});

test("a missing tag never triggers sibling or reference reads", async () => {
  const context = contextFixture();
  context.consoleReads.cms.tags.getCmsTagById.mockResolvedValue(undefined);
  expect(await call(adminConsoleReadsRouter.getAdminCmsTagDetail, { id: "missing-tag" }, { context })).toBeNull();
  expect(context.consoleReads.cms.tags.getCmsTagLocaleSiblings).not.toHaveBeenCalled();
  expect(context.consoleReads.cms.tags.getCmsEntriesByTagId).not.toHaveBeenCalled();
});

test("a single locale does not list tag coverage", async () => {
  const context = contextFixture();
  context.consoleReads.cms.enabledLocales = [DEFAULT_LOCALE];
  expect(await call(adminConsoleReadsRouter.getAdminCmsTagLocaleCoverage, undefined, { context })).toEqual(new Map());
  expect(context.consoleReads.cms.tags.getCmsTagLocaleCoverage).not.toHaveBeenCalled();
});

test.skipIf(cmsNavigationKeys.length === 0)("navigation uses fresh entries and slug-based translation coverage", async () => {
  const context = contextFixture();
  const navigationKey = cmsNavigationKeys[0];
  const collection = cmsConfig.navigations[navigationKey].collectionSlug;
  context.consoleReads.cms.collectionForNavigation.mockReturnValue(collection);
  const entries = [entryFixture({ id: "entry-one", slug: "shared-slug", collection }), entryFixture({ id: "entry-two", slug: "untranslated", collection })];
  const initialTree = { nodes: [], iconBodyByKey: {} };
  context.consoleReads.cms.navigation.getFreshCmsNavigationWithEntries.mockResolvedValue({ tree: initialTree, entries });
  context.consoleReads.cms.entries.getEntryLocalesForSlugs.mockResolvedValue(new Map([["shared-slug", new Set(LOCALES)]]));
  const result = await call(adminConsoleReadsRouter.getAdminCmsNavigation, { navigationKey }, { context });
  expect(result).toEqual({ initialTree, entries, entryLocalesByEntryId: { "entry-one": [...LOCALES], "entry-two": [] } });
  expect(context.consoleReads.cms.navigation.getFreshCmsNavigationWithEntries).toHaveBeenCalledExactlyOnceWith({ navigationKey, status: "all" });
  expect(context.consoleReads.cms.entries.getEntryLocalesForSlugs).toHaveBeenCalledExactlyOnceWith({ collectionSlug: collection, slugs: ["shared-slug", "untranslated"], status: "all" });
});

test("feedback not found preserves its error and never lists contact history", async () => {
  const context = contextFixture();
  const failure = new Error("feedback not found");
  context.consoleReads.feedback.getFeedback.mockRejectedValue(failure);
  await expect(call(adminConsoleReadsRouter.getAdminFeedbackDetail, { feedbackId: "missing" }, { context })).rejects.toBe(failure);
  expect(context.consoleReads.feedback.listFeedbackContacts).not.toHaveBeenCalled();
});

test("sitemap totals cover the full native basis beyond the display window", async () => {
  const context = contextFixture();
  const count = SEO_CHECK_ADMIN_LIMITS.maxXmlEntries + 3;
  const basis = seoBasisFixture({ count });
  context.consoleReads.seo.pages.readAdminDirectoryBasis.mockResolvedValue(basis);
  const result = await call(adminConsoleReadsRouter.getAdminSeoSitemap, undefined, { context });
  expect(result.count).toBe(count);
  expect(result.entries).toHaveLength(SEO_CHECK_ADMIN_LIMITS.maxXmlEntries);
  expect(result.basis).toBe(basis.directory.collectedAt);
  expect(result.completeness).toBe(basis.directory.completeness);
  expect(context.consoleReads.seo.pages.readAdminDirectoryBasis).toHaveBeenCalledOnce();
});

test("SEO rule reports share one native basis and never start HTTP observations", async () => {
  const context = contextFixture();
  const basis = seoBasisFixture({ count: 1 });
  const fetchOrigin = vi.fn<typeof fetch>();
  const checks = createSeoCheckService({
    pages: context.consoleReads.seo.pages,
    requireAdmin: async () => ({ userId: "staff" }),
    checkRateLimit: async () => ({ success: true, reset: CAPTURED_AT.getTime() }),
    now: context.consoleReads.seo.now,
    rateLimitExceeded: () => new Error("rate limited"),
    transport: { now: context.consoleReads.seo.now, fetchOrigin: ORIGIN, runtimeKind: "worker", fetch: fetchOrigin },
  });
  context.consoleReads.seo.pages.readAdminDirectoryBasis.mockResolvedValue(basis);
  context.consoleReads.seo.checks.prepareInput.mockImplementation(checks.prepareInput);
  const report = await call(adminConsoleReadsRouter.getAdminSeoRules, undefined, { context });
  expect(report.basis.directoryBasis.collectedAt).toBe(basis.directory.collectedAt);
  expect(report.coverage.knownTargets).toEqual({ state: "known", value: 1 });
  expect(context.consoleReads.seo.pages.readAdminDirectoryBasis).toHaveBeenCalledOnce();
  expect(context.consoleReads.seo.checks.prepareInput).toHaveBeenCalledExactlyOnceWith({ basis });
  expect(fetchOrigin).not.toHaveBeenCalled();
});

test("scheduler projection excludes raw preview bodies and preserves unavailable observations", async () => {
  const context = contextFixture();
  context.consoleReads.scheduler.listScheduledJobsForAdmin.mockResolvedValue([]);
  const metrics = { status: "missing-binding", queueName: "fixture-queue", message: "binding unavailable" } as const;
  context.consoleReads.scheduler.getSchedulerQueueMetricsForAdmin.mockResolvedValue(metrics);
  context.consoleReads.scheduler.previewSchedulerQueueForAdmin.mockResolvedValue({ status: "ready", queueId: "queue-id", queueName: "fixture-queue", messages: [
    { id: "message-id", attempts: 2, body: { retainedOnlyOnServer: true }, bodyText: "native-safe-preview", metadata: {}, publishedAt: CAPTURED_AT },
  ] });
  const result = await call(adminConsoleReadsRouter.getAdminSchedulerStatus, undefined, { context });
  expect(result.queueMetrics).toEqual(metrics);
  expect(result.queuePreview).toEqual({ status: "ready", queueId: "queue-id", queueName: "fixture-queue", messages: [
    { id: "message-id", attempts: 2, bodyText: "native-safe-preview", metadata: {}, publishedAt: CAPTURED_AT.toISOString() },
  ] });
  expect(JSON.stringify(result)).not.toContain("retainedOnlyOnServer");
});

test("native cookie RPC keeps user Dates and tag Map/Set values intact", async () => {
  const context = contextFixture();
  context.consoleReads.users.getAdminUserDetail.mockResolvedValue(userFixture());
  context.consoleReads.cms.tags.getCmsTagLocaleCoverage.mockResolvedValue(new Map([["tag-slug", new Set(LOCALES)]]));
  const { client, responses } = httpFixture({ context });
  const user = await client.getAdminUserDetail({ userId: "target" });
  expect(user.createdAt).toEqual(CAPTURED_AT);
  expect(user.passkeys[0].createdAt).toBeInstanceOf(Date);
  const coverage = await client.getAdminCmsTagLocaleCoverage();
  expect(coverage).toBeInstanceOf(Map);
  if (LOCALES.length > 1) {
    expect(coverage.get("tag-slug")).toEqual(new Set(LOCALES));
  } else {
    expect(coverage.size).toBe(0);
  }
  expect(responses.every((response) => response.headers.get("cache-control")?.includes("no-store"))).toBe(true);
});

test.each([{ anonymous: true, liveAdmin: true, status: 401 }, { anonymous: false, liveAdmin: false, status: 403 }])("cookie admission refuses before provider construction: $status", async ({ anonymous, liveAdmin, status }) => {
  const context = contextFixture();
  const session = anonymous ? null : sessionFixture();
  const { app, providers, readCookieSession, isLiveAdmin } = httpFixture({ context, session, liveAdmin });
  const response = await app.request(`${ORIGIN}/api/browser/operations/getAdminUserDetail`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: "malformed-before-input-decoding" });
  expect(response.status).toBe(status);
  expect(readCookieSession).toHaveBeenCalledOnce();
  if (session) {
    expect(isLiveAdmin).toHaveBeenCalledExactlyOnceWith({ userId: session.userId });
  } else {
    expect(isLiveAdmin).not.toHaveBeenCalled();
  }
  expect(providers).not.toHaveBeenCalled();
  expect(context.consoleReads.users.getAdminUserDetail).not.toHaveBeenCalled();
});

function httpFixture({ context, session = sessionFixture(), liveAdmin = true }: { context: AdminConsoleReadContext; session?: CookieSession | null; liveAdmin?: boolean }) {
  const providers = vi.fn(() => context);
  const readCookieSession = vi.fn<HttpOperationDependencies["readCookieSession"]>(async () => session);
  const isLiveAdmin = vi.fn<HttpOperationDependencies["isLiveAdmin"]>(async () => liveAdmin);
  const guard = createBrowserHttpOperation({ readCookieSession, isLiveAdmin, assertCapability: () => assertCmsEnabled(), createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }) });
  const app = new Hono<ApiEnv>().route("/", createBrowserRpcRoutes({ router: adminConsoleReadsRouter, guard, createContext: providers }));
  const responses: Response[] = [];
  vi.stubGlobal("location", { origin: ORIGIN, pathname: "/" });
  vi.stubGlobal("fetch", async (request: Request, init: RequestInit) => {
    const headers = new Headers(request.headers);
    headers.set("origin", ORIGIN);
    const response = await app.fetch(new Request(request, { ...init, headers }));
    responses.push(response.clone());
    return response;
  });
  return { app, providers, readCookieSession, isLiveAdmin, responses, client: createBrowserRpcClient({ contract: adminConsoleReadsContract }) };
}

function userFixture(): AdminUserDetail {
  return { id: "target", email: "authoritative@example.test", firstName: "Fixture", lastName: null, avatar: null, role: ROLES_ENUM.ADMIN, name: "Fixture", emailVerified: true, emailVerifiedAt: CAPTURED_AT, signUpIpAddress: null,
    createdAt: CAPTURED_AT, updatedAt: CAPTURED_AT, lastActiveAt: null, bannedAt: null,
    passkeys: [{ id: "passkey-row", aaguid: null, counter: 1, name: null, deviceType: "singleDevice", backedUp: false, createdAt: CAPTURED_AT }] };
}

function sessionFixture(): CookieSession {
  return { kind: "cookie", id: "session-row", userId: "target", createdAt: CAPTURED_AT.getTime(), expiresAt: CAPTURED_AT.getTime() + 60_000, user: { ...userFixture(), preferredLocale: DEFAULT_LOCALE } };
}

function entryFixture({ id, slug, collection }: { id: string; slug: string; collection: CmsCollectionListItem["collection"] }): CmsCollectionListItem {
  return { id, slug, collection, title: slug, seoDescription: null, status: "draft", publishedAt: null, featuredImageId: null, createdBy: "staff", locale: DEFAULT_LOCALE, sourceContentHashes: null, createdAt: CAPTURED_AT, updatedAt: CAPTURED_AT, updateCounter: 1 };
}

function seoBasisFixture({ count }: { count: number }): AdminDirectoryBasis {
  const pages = Array.from({ length: count }, (_, index): PageFacts => ({
    candidate: { source: { kind: "code", sourceId: "fixture-source", recordId: `page-${index}` }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: `group-${index}`, collection: "fixture", kind: "static", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: `/fixture-${index}`, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: `Page ${index}`, description: "A fixture page", contentPresence: "present", seo: {},
  }));
  const context: SeoContext = {
    canonicalSiteUrl: ORIGIN, evaluatedAt: CAPTURED_AT.toISOString(), environment: "production", productionIndexingEnabled: true,
    enabledLocales: [DEFAULT_LOCALE], defaultLocale: DEFAULT_LOCALE, sources: [{ sourceId: "fixture-source", enabled: true }], conflictedKeys: [],
    collections: [{ collection: "fixture", indexing: "allow", sitemap: "include" }], defaults: { siteName: "Fixture", titleTemplate: "%s", title: "Fixture", description: "Fixture site" },
  };
  const resolutions = resolveDirectorySeo({ pages, context });
  return {
    context,
    directory: { collectedAt: CAPTURED_AT.toISOString(), configurationRevision: "fixture-revision", contentRelease: "fixture-release", audience: "admin", completeness: "complete", pages, sources: [{ sourceId: "fixture-source", state: "complete" }], conflicts: [], diagnostics: [] },
    rows: pages.map((page, index) => ({ page, seo: resolutions[index], conflicts: [] })),
  };
}

function contextFixture() {
  return {
    operation: { authorize: vi.fn(async () => null), getLocale: async () => DEFAULT_LOCALE, getAnalyticsAttribution: async () => ({ sourceSurface: "system" as const, contextId: null }) },
    consoleReads: {
      users: { getAdminUserDetail: vi.fn<AdminConsoleReadCapabilities["users"]["getAdminUserDetail"]>() },
      nativeIdentity: { getAuthenticationMethods: vi.fn<AdminConsoleReadCapabilities["nativeIdentity"]["getAuthenticationMethods"]>(), getDiagnostics: vi.fn<AdminConsoleReadCapabilities["nativeIdentity"]["getDiagnostics"]>() },
      bans: { getUserBanImpact: vi.fn<AdminConsoleReadCapabilities["bans"]["getUserBanImpact"]>(), listUserBanEvents: vi.fn<AdminConsoleReadCapabilities["bans"]["listUserBanEvents"]>() },
      credentials: { getUserCredentials: vi.fn<AdminConsoleReadCapabilities["credentials"]["getUserCredentials"]>() },
      teams: { getAdminTeamHeader: vi.fn<AdminConsoleReadCapabilities["teams"]["getAdminTeamHeader"]>(), listTeamMembers: vi.fn<AdminConsoleReadCapabilities["teams"]["listTeamMembers"]>(), listTeamInvitations: vi.fn<AdminConsoleReadCapabilities["teams"]["listTeamInvitations"]>(), listTeamApiKeys: vi.fn<AdminConsoleReadCapabilities["teams"]["listTeamApiKeys"]>() },
      apiKeys: { listAdminApiKeys: vi.fn<AdminConsoleReadCapabilities["apiKeys"]["listAdminApiKeys"]>(), getAdminCustomerApiKeys: vi.fn<AdminConsoleReadCapabilities["apiKeys"]["getAdminCustomerApiKeys"]>(), getAdminApiKeyFeatureState: vi.fn<AdminConsoleReadCapabilities["apiKeys"]["getAdminApiKeyFeatureState"]>() },
      oauthGrants: { listAdminOAuthGrants: vi.fn<AdminConsoleReadCapabilities["oauthGrants"]["listAdminOAuthGrants"]>() },
      apiPresentation: { scopeNames: [], endpoints: { rest: `${ORIGIN}/internal-api`, mcp: `${ORIGIN}/internal-mcp`, openapi: `${ORIGIN}/internal-spec`, docs: "/internal-docs" } },
      analytics: { get: vi.fn<AdminConsoleReadCapabilities["analytics"]["get"]>() },
      resources: { get: vi.fn<AdminConsoleReadCapabilities["resources"]["get"]>(), withStripeIdentity: vi.fn<AdminConsoleReadCapabilities["resources"]["withStripeIdentity"]>() },
      config: { diagnostics: vi.fn<AdminConsoleReadCapabilities["config"]["diagnostics"]>(), features: vi.fn<AdminConsoleReadCapabilities["config"]["features"]>(), history: vi.fn<AdminConsoleReadCapabilities["config"]["history"]>() },
      database: { dictionary: vi.fn<AdminConsoleReadCapabilities["database"]["dictionary"]>(), schemaGraph: vi.fn<AdminConsoleReadCapabilities["database"]["schemaGraph"]>(), inspector: { list: vi.fn<AdminConsoleReadCapabilities["database"]["inspector"]["list"]>(), describe: vi.fn<AdminConsoleReadCapabilities["database"]["inspector"]["describe"]>() } },
      scheduler: { listScheduledJobsForAdmin: vi.fn<AdminConsoleReadCapabilities["scheduler"]["listScheduledJobsForAdmin"]>(), getSchedulerQueueMetricsForAdmin: vi.fn<AdminConsoleReadCapabilities["scheduler"]["getSchedulerQueueMetricsForAdmin"]>(), previewSchedulerQueueForAdmin: vi.fn<AdminConsoleReadCapabilities["scheduler"]["previewSchedulerQueueForAdmin"]>() },
      system: { getAvailability: vi.fn<AdminConsoleReadCapabilities["system"]["getAvailability"]>() },
      cms: {
        entries: { getEntryLocalesForSlugs: vi.fn<AdminConsoleReadCapabilities["cms"]["entries"]["getEntryLocalesForSlugs"]>() },
        tags: { getCmsTagLocaleCoverage: vi.fn<AdminConsoleReadCapabilities["cms"]["tags"]["getCmsTagLocaleCoverage"]>(), getCmsTagById: vi.fn<AdminConsoleReadCapabilities["cms"]["tags"]["getCmsTagById"]>(), getCmsTagLocaleSiblings: vi.fn<AdminConsoleReadCapabilities["cms"]["tags"]["getCmsTagLocaleSiblings"]>(), getCmsEntriesByTagId: vi.fn<AdminConsoleReadCapabilities["cms"]["tags"]["getCmsEntriesByTagId"]>() },
        navigation: { getFreshCmsNavigationWithEntries: vi.fn<AdminConsoleReadCapabilities["cms"]["navigation"]["getFreshCmsNavigationWithEntries"]>() },
        collectionForNavigation: vi.fn<AdminConsoleReadCapabilities["cms"]["collectionForNavigation"]>(), enabledLocales: [...LOCALES],
      },
      seo: { overview: vi.fn<AdminConsoleReadCapabilities["seo"]["overview"]>(), directory: vi.fn<AdminConsoleReadCapabilities["seo"]["directory"]>(), page: vi.fn<AdminConsoleReadCapabilities["seo"]["page"]>(), pages: { readAdminDirectoryBasis: vi.fn<AdminConsoleReadCapabilities["seo"]["pages"]["readAdminDirectoryBasis"]>() }, checks: { prepareInput: vi.fn<AdminConsoleReadCapabilities["seo"]["checks"]["prepareInput"]>() }, now: () => CAPTURED_AT.getTime() },
      feedback: { listFeedback: vi.fn<AdminConsoleReadCapabilities["feedback"]["listFeedback"]>(), getFeedback: vi.fn<AdminConsoleReadCapabilities["feedback"]["getFeedback"]>(), listFeedbackContacts: vi.fn<AdminConsoleReadCapabilities["feedback"]["listFeedbackContacts"]>() },
    },
  } satisfies AdminConsoleReadContext;
}
