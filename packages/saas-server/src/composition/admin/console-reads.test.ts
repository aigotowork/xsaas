/** @aiPurpose Ensure context projection cannot eagerly create unrelated administration services or retain them across requests. */
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ADMIN_API_BASE_PATH, ADMIN_API_DOCS_PATH, ADMIN_API_OPENAPI_PATH, ADMIN_MCP_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { createAdminConsoleReadContext } from "./console-reads";

const factories = vi.hoisted(() => ({
  users: vi.fn(() => ({ getAdminUserDetail: vi.fn() })), nativeIdentity: vi.fn(), bans: vi.fn(), credentials: vi.fn(), teams: vi.fn(), apiKeys: vi.fn(), oauthGrants: vi.fn(), analytics: vi.fn(), entries: vi.fn(), tags: vi.fn(), feedback: vi.fn(), scheduler: vi.fn(), pages: vi.fn(), checks: vi.fn(), inspector: vi.fn(), system: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/server.ts", () => ({ getConfigDiagnostics: vi.fn() }));
vi.mock("@xsaas/app/config/features/runtime.ts", () => ({ getRuntimeFeatures: vi.fn() }));
vi.mock("@xsaas/app/config/features/store.ts", () => ({ listFeatureOverrideHistory: vi.fn() }));
vi.mock("@xsaas/app/db/dictionary/index.ts", () => ({ getDatabaseDictionary: vi.fn() }));
vi.mock("@xsaas/app/db/dictionary/graph.ts", () => ({ getDatabaseSchemaGraph: vi.fn() }));
vi.mock("@xsaas/saas-cloudflare/composition/external-resources.ts", () => ({ getExternalResources: vi.fn(), getExternalResourcesWithStripeIdentity: vi.fn() }));
vi.mock("../identity/index", () => ({ createApplicationUserAdministration: factories.users, createApplicationNativeIdentityAdministration: factories.nativeIdentity, createApplicationAccountBanAdministration: factories.bans, createApplicationUserCredentialAdministration: factories.credentials, createApplicationAdminApiKeyAdministration: factories.apiKeys }));
vi.mock("../identity/native-identity", () => ({ createApplicationNativeIdentityAdministration: factories.nativeIdentity }));
vi.mock("../identity/admin-oauth", () => ({ createApplicationAdminOAuthGrants: factories.oauthGrants }));
vi.mock("../teams/administration", () => ({ createApplicationAdminTeamReader: factories.teams }));
vi.mock("../analytics/service", () => ({ createApplicationAnalyticsService: factories.analytics }));
vi.mock("../cms/reads/entry", () => ({ createApplicationCmsEntryReader: factories.entries }));
vi.mock("../cms/reads/tag", () => ({ createApplicationCmsTagReader: factories.tags }));
vi.mock("../cms/reads/navigation", () => ({ getFreshCmsNavigationWithEntries: vi.fn() }));
vi.mock("../communications/feedback", () => ({ createApplicationFeedbackService: factories.feedback }));
vi.mock("../scheduler/index", () => ({ createApplicationSchedulerDiagnostics: factories.scheduler }));
vi.mock("../seo/index", () => ({ createApplicationSeoPageService: factories.pages, createApplicationSeoCheckService: factories.checks }));
vi.mock("../seo/administration", () => ({ readAdminSeoOverview: vi.fn(), readAdminSeoDirectory: vi.fn(), readAdminSeoPage: vi.fn() }));
vi.mock("./database-inspector", () => ({ createApplicationDatabaseInspector: factories.inspector }));
vi.mock("./system", () => ({ createApplicationAdminSystemActions: factories.system }));

beforeEach(() => vi.clearAllMocks());

test("the transport's context spread does not invoke service factories", () => {
  const operation = operationFixture();
  const context = { ...createAdminConsoleReadContext({ operation }) };
  expect(context.operation).toBe(operation);
  for (const factory of Object.values(factories)) {
    expect(factory).not.toHaveBeenCalled();
  }
});

test("native service instances are shared only inside one request", () => {
  const first = createAdminConsoleReadContext({ operation: operationFixture() });
  const second = createAdminConsoleReadContext({ operation: operationFixture() });
  expect(first.consoleReads.users).toBe(first.consoleReads.users);
  expect(factories.users).toHaveBeenCalledOnce();
  expect(second.consoleReads.users).not.toBe(first.consoleReads.users);
  expect(factories.users).toHaveBeenCalledTimes(2);
  for (const [name, factory] of Object.entries(factories)) {
    if (name !== "users") {
      expect(factory).not.toHaveBeenCalled();
    }
  }
});

test("internal endpoint and scope discovery comes from the selected application", () => {
  const { apiPresentation } = createAdminConsoleReadContext({ operation: operationFixture() }).consoleReads;
  expect(apiPresentation.scopeNames).toBe(ADMIN_SCOPE_NAMES);
  expect(apiPresentation.endpoints).toEqual({ rest: `${SITE_URL}${ADMIN_API_BASE_PATH}`, mcp: `${SITE_URL}${ADMIN_MCP_PATH}`, openapi: `${SITE_URL}${ADMIN_API_OPENAPI_PATH}`, docs: ADMIN_API_DOCS_PATH });
});

function operationFixture(): OperationContext {
  return { authorize: async () => null, getLocale: async () => DEFAULT_LOCALE, getAnalyticsAttribution: async () => ({ sourceSurface: "system", contextId: null }) };
}
