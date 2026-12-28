/** @aiPurpose Select existing native administration readers lazily inside the admitted operation's request scope. */
import "server-only";
import { ADMIN_API_BASE_PATH, ADMIN_API_DOCS_PATH, ADMIN_API_OPENAPI_PATH, ADMIN_MCP_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getConfigDiagnostics } from "@xsaas/app/config/server.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { listFeatureOverrideHistory } from "@xsaas/app/config/features/store.ts";
import { getDatabaseDictionary } from "@xsaas/app/db/dictionary/index.ts";
import { getDatabaseSchemaGraph } from "@xsaas/app/db/dictionary/graph.ts";
import { getExternalResources, getExternalResourcesWithStripeIdentity } from "@xsaas/saas-cloudflare/composition/external-resources.ts";
import { ADMIN_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { getCmsNavigationConfig } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import type { AdminConsoleReadContext, AdminConsoleReadCapabilities } from "@xsaas/saas-server/modules/administration/operations/console-read-procedures.ts";
import { createApplicationAccountBanAdministration, createApplicationAdminApiKeyAdministration, createApplicationUserAdministration, createApplicationUserCredentialAdministration } from "../identity/index";
import { createApplicationNativeIdentityAdministration } from "../identity/native-identity";
import { createApplicationAdminOAuthGrants } from "../identity/admin-oauth";
import { createApplicationAdminTeamReader } from "../teams/administration";
import { createApplicationAnalyticsService } from "../analytics/service";
import { createApplicationCmsEntryReader } from "../cms/reads/entry";
import { createApplicationCmsTagReader } from "../cms/reads/tag";
import * as navigationReads from "../cms/reads/navigation";
import { createApplicationFeedbackService } from "../communications/feedback";
import { createApplicationSchedulerDiagnostics } from "../scheduler/index";
import { createApplicationSeoPageService, createApplicationSeoCheckService } from "../seo/index";
import { readAdminSeoOverview, readAdminSeoDirectory, readAdminSeoPage } from "../seo/administration";
import { createApplicationDatabaseInspector } from "./database-inspector";
import { createApplicationAdminSystemActions } from "./system";

/** @aiPurpose Supply narrow native readers after operation admission without acquiring unrelated stores. @aiUsage Register with withOperation:true; transport must retain the admitted cookie-session scope through provider and procedure invocation. Never retain this context across requests. */
export function createAdminConsoleReadContext({ operation }: { operation: OperationContext }): AdminConsoleReadContext {
  let users: AdminConsoleReadCapabilities["users"] | undefined;
  let nativeIdentity: AdminConsoleReadCapabilities["nativeIdentity"] | undefined;
  let bans: AdminConsoleReadCapabilities["bans"] | undefined;
  let credentials: AdminConsoleReadCapabilities["credentials"] | undefined;
  let teams: AdminConsoleReadCapabilities["teams"] | undefined;
  let apiKeys: AdminConsoleReadCapabilities["apiKeys"] | undefined;
  let oauthGrants: AdminConsoleReadCapabilities["oauthGrants"] | undefined;
  let analytics: AdminConsoleReadCapabilities["analytics"] | undefined;
  let inspector: AdminConsoleReadCapabilities["database"]["inspector"] | undefined;
  let scheduler: AdminConsoleReadCapabilities["scheduler"] | undefined;
  let system: AdminConsoleReadCapabilities["system"] | undefined;
  let entries: AdminConsoleReadCapabilities["cms"]["entries"] | undefined;
  let tags: AdminConsoleReadCapabilities["cms"]["tags"] | undefined;
  let pages: AdminConsoleReadCapabilities["seo"]["pages"] | undefined;
  let checks: AdminConsoleReadCapabilities["seo"]["checks"] | undefined;
  let feedback: AdminConsoleReadCapabilities["feedback"] | undefined;

  return {
    operation,
    consoleReads: {
      get users() {
        return users ??= createApplicationUserAdministration();
      },
      get nativeIdentity() {
        return nativeIdentity ??= createApplicationNativeIdentityAdministration();
      },
      get bans() {
        return bans ??= createApplicationAccountBanAdministration();
      },
      get credentials() {
        return credentials ??= createApplicationUserCredentialAdministration();
      },
      get teams() {
        return teams ??= createApplicationAdminTeamReader();
      },
      get apiKeys() {
        return apiKeys ??= createApplicationAdminApiKeyAdministration();
      },
      get oauthGrants() {
        return oauthGrants ??= createApplicationAdminOAuthGrants();
      },
      apiPresentation: {
        scopeNames: ADMIN_SCOPE_NAMES,
        endpoints: { rest: `${SITE_URL}${ADMIN_API_BASE_PATH}`, mcp: `${SITE_URL}${ADMIN_MCP_PATH}`, openapi: `${SITE_URL}${ADMIN_API_OPENAPI_PATH}`, docs: ADMIN_API_DOCS_PATH },
      },
      get analytics() {
        return analytics ??= createApplicationAnalyticsService().status;
      },
      resources: { get: getExternalResources, withStripeIdentity: getExternalResourcesWithStripeIdentity },
      config: { diagnostics: getConfigDiagnostics, features: getRuntimeFeatures, history: listFeatureOverrideHistory },
      database: {
        dictionary: getDatabaseDictionary,
        schemaGraph: getDatabaseSchemaGraph,
        get inspector() {
          return inspector ??= createApplicationDatabaseInspector();
        },
      },
      get scheduler() {
        return scheduler ??= createApplicationSchedulerDiagnostics();
      },
      get system() {
        return system ??= createApplicationAdminSystemActions();
      },
      cms: {
        get entries() {
          return entries ??= createApplicationCmsEntryReader();
        },
        get tags() {
          return tags ??= createApplicationCmsTagReader();
        },
        navigation: navigationReads,
        collectionForNavigation: ({ navigationKey }) => getCmsNavigationConfig(navigationKey).collectionSlug,
        enabledLocales: ENABLED_LOCALES,
      },
      seo: {
        overview: readAdminSeoOverview,
        directory: readAdminSeoDirectory,
        page: readAdminSeoPage,
        get pages() {
          return pages ??= createApplicationSeoPageService();
        },
        get checks() {
          return checks ??= createApplicationSeoCheckService();
        },
        now: Date.now,
      },
      get feedback() {
        return feedback ??= createApplicationFeedbackService();
      },
    },
  };
}
