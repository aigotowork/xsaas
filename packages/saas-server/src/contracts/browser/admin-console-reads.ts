/** @aiPurpose Declare the missing native administration reads for generated private browser clients. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { listFeedbackContactsSchema, listFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { adminConsoleConfigSchema, adminConsoleLocaleSchema, adminConsoleNavigationSchema, adminConsoleResourcesSchema, adminConsoleSeoDirectorySchema, adminConsoleSeoPageSchema, adminConsoleTagSchema, adminConsoleTeamSchema, adminConsoleUserSchema } from "@xsaas/saas-server/modules/administration/schemas/console-read-views.ts";
import type { AdminAnalyticsStatusView, AdminApiAccessView, AdminCmsNavigationView, AdminCmsTagDetailView, AdminConfigView, AdminDatabaseWorkspaceView, AdminFeedbackDetailView, AdminSchedulerStatusView, AdminSeoDirectoryView, AdminSeoPageView, AdminSeoSitemapView, AdminTeamSections, AdminUserBanState } from "@xsaas/saas-server/modules/administration/schemas/console-read-views.ts";
import type { AdminCustomerApiKeyWorkspace, AdminUserCredentials, AdminUserDetail } from "@xsaas/saas-server/modules/account/administration/contracts.ts";
import type { AdminAuthenticationMethod, AdminIdentityDiagnostics } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import type { AdminTeamHeader } from "@xsaas/saas-server/modules/administration/teams/model/contracts.ts";
import type { AdminSystemActionAvailability } from "@xsaas/saas-server/modules/administration/system-actions/contracts.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/contracts.ts";
import type { AdminInventoryResult } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { SeoCheckReport } from "@xsaas/saas-server/modules/seo/checks/contracts.ts";
import type { FeedbackPage } from "@xsaas/saas-server/modules/feedback/model/index.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

const READ_POLICY = { auth: "admin", serverAction: "admin-console-reads", browserAction: false } as const;
const CMS_READ_POLICY = { ...READ_POLICY, capability: "cms" } as const;

/** @aiPurpose Expose native safe DTOs without adding bearer endpoints or duplicating existing operations. @aiUsage Register once in browserContractDomains; type<T> preserves native wire types and does not perform runtime output validation. */
export const adminConsoleReadsContract = {
  getAdminUserDetail: browserOperation({ ...READ_POLICY, operationId: "getAdminUserDetail", input: adminConsoleUserSchema, output: type<AdminUserDetail>() }),
  getAdminUserAuthenticationMethods: browserOperation({ ...READ_POLICY, operationId: "getAdminUserAuthenticationMethods", input: adminConsoleUserSchema, output: type<AdminAuthenticationMethod[]>() }),
  getAdminUserIdentityDiagnostics: browserOperation({ ...READ_POLICY, operationId: "getAdminUserIdentityDiagnostics", input: adminConsoleUserSchema, output: type<AdminIdentityDiagnostics>() }),
  getAdminUserBanState: browserOperation({ ...READ_POLICY, operationId: "getAdminUserBanState", input: adminConsoleUserSchema, output: type<AdminUserBanState>() }),
  getAdminUserCredentials: browserOperation({ ...READ_POLICY, operationId: "getAdminUserCredentials", input: adminConsoleUserSchema, output: type<AdminUserCredentials>() }),
  getAdminTeamHeader: browserOperation({ ...READ_POLICY, operationId: "getAdminTeamHeader", input: adminConsoleTeamSchema, output: type<AdminTeamHeader>() }),
  getAdminTeamSections: browserOperation({ ...READ_POLICY, operationId: "getAdminTeamSections", input: adminConsoleTeamSchema, output: type<AdminTeamSections>() }),
  getAdminApiAccess: browserOperation({ ...READ_POLICY, operationId: "getAdminApiAccess", input: z.void(), output: type<AdminApiAccessView>() }),
  getAdminCustomerApiKeys: browserOperation({ ...READ_POLICY, operationId: "getAdminCustomerApiKeys", input: adminCustomerApiKeyQuerySchema, output: type<AdminCustomerApiKeyWorkspace>() }),
  getAdminAnalyticsStatus: browserOperation({ ...READ_POLICY, operationId: "getAdminAnalyticsStatus", input: z.void(), output: type<AdminAnalyticsStatusView>() }),
  getAdminConfig: browserOperation({ ...READ_POLICY, operationId: "getAdminConfig", input: adminConsoleConfigSchema, output: type<AdminConfigView>() }),
  getAdminResources: browserOperation({ ...READ_POLICY, operationId: "getAdminResources", input: adminConsoleResourcesSchema, output: type<readonly ExternalResource[]>() }),
  getAdminDatabaseWorkspace: browserOperation({ ...READ_POLICY, operationId: "getAdminDatabaseWorkspace", input: adminConsoleLocaleSchema, output: type<AdminDatabaseWorkspaceView>() }),
  getAdminSchedulerStatus: browserOperation({ ...READ_POLICY, operationId: "getAdminSchedulerStatus", input: z.void(), output: type<AdminSchedulerStatusView>() }),
  getAdminSystemAvailability: browserOperation({ ...READ_POLICY, operationId: "getAdminSystemAvailability", input: z.void(), output: type<AdminSystemActionAvailability>() }),
  getAdminCmsTagLocaleCoverage: browserOperation({ ...CMS_READ_POLICY, operationId: "getAdminCmsTagLocaleCoverage", input: z.void(), output: type<Map<string, Set<Locale>>>() }),
  getAdminCmsTagDetail: browserOperation({ ...CMS_READ_POLICY, operationId: "getAdminCmsTagDetail", input: adminConsoleTagSchema, output: type<AdminCmsTagDetailView | null>() }),
  getAdminCmsNavigation: browserOperation({ ...CMS_READ_POLICY, operationId: "getAdminCmsNavigation", input: adminConsoleNavigationSchema, output: type<AdminCmsNavigationView>() }),
  getAdminSeoOverview: browserOperation({ ...READ_POLICY, operationId: "getAdminSeoOverview", input: z.void(), output: type<AdminInventoryResult>() }),
  getAdminSeoDirectory: browserOperation({ ...READ_POLICY, operationId: "getAdminSeoDirectory", input: adminConsoleSeoDirectorySchema, output: type<AdminSeoDirectoryView>() }),
  getAdminSeoPage: browserOperation({ ...READ_POLICY, operationId: "getAdminSeoPage", input: adminConsoleSeoPageSchema, output: type<AdminSeoPageView>() }),
  getAdminSeoRules: browserOperation({ ...READ_POLICY, operationId: "getAdminSeoRules", input: z.void(), output: type<SeoCheckReport>() }),
  getAdminSeoSitemap: browserOperation({ ...READ_POLICY, operationId: "getAdminSeoSitemap", input: z.void(), output: type<AdminSeoSitemapView>() }),
  getAdminFeedbackPage: browserOperation({ ...READ_POLICY, operationId: "getAdminFeedbackPage", input: listFeedbackSchema, output: type<FeedbackPage>() }),
  getAdminFeedbackDetail: browserOperation({ ...READ_POLICY, operationId: "getAdminFeedbackDetail", input: listFeedbackContactsSchema, output: type<AdminFeedbackDetailView>() }),
};
