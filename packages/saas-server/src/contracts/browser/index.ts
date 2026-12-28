import { accountContract } from "./account";
import { adminBillingBrowserContract } from "./admin-billing";
import { adminIdentityContract } from "./admin-identity";
import { administrationContract } from "./administration";
import { adminPromotionsBrowserContract } from "./admin-promotions";
import { analyticsContextContract } from "./analytics-context";
import { billingBrowserContract } from "./billing";
import { cmsContract } from "./cms";
import { contentContract } from "./content";
import { feedbackBrowserContract } from "./feedback";
import { feedbackAdminBrowserContract } from "./feedback-admin";
import { identityContract } from "./identity";
import { mailComposeContract } from "./mail-compose";
import { notificationBrowserContract } from "./notifications";
import { oauthConsentContract } from "./oauth-consent";
import { preferencesContract } from "./preferences";
import { workspaceBrowserContract } from "./workspaces";
import { bootstrapContract } from "./bootstrap";
import { databaseInspectorContract } from "./database-inspector";
import { workspaceReadContract } from "./workspace-reads";
import { adminConsoleReadsContract } from "./admin-console-reads";
import { adminFinanceReadsContract } from "./admin-finance-reads";

/** Private operations select Actions or browser HTTP without entering public/admin discovery. */
export const browserContractDomains = {
  "admin-console-reads": {
    contract: adminConsoleReadsContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/admin-console-reads.ts", export: "adminConsoleReadsContract" },
    module: "@xsaas/saas-server/modules/administration/operations/console-read-procedures.ts", router: "adminConsoleReadsRouter",
    createContext: { module: "@xsaas/saas-server/composition/admin/console-reads.ts", export: "createAdminConsoleReadContext", withOperation: true },
  },
  "admin-finance-reads": {
    contract: adminFinanceReadsContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/admin-finance-reads.ts", export: "adminFinanceReadsContract" },
    module: "@xsaas/saas-server/modules/billing/operations/admin-read-procedures.ts", router: "adminFinanceReadsRouter",
    createContext: { module: "@xsaas/saas-server/composition/billing/admin-reads.ts", export: "createAdminFinanceReadContext", withOperation: true, async: true },
  },
  "workspace-reads": {
    contract: workspaceReadContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/workspace-reads.ts", export: "workspaceReadContract" },
    module: "@xsaas/saas-server/runtime/http/browser/workspace-reads.ts", router: "workspaceReadsRouter",
    contextProviders: { workspaceReads: { module: "@xsaas/saas-server/composition/teams/browser-reads.ts", export: "createApplicationWorkspaceReads", withOperation: true } },
  },
  bootstrap: {
    contract: bootstrapContract, module: "@xsaas/saas-server/runtime/http/browser/bootstrap.ts", router: "bootstrapRouter",
    contractSource: { module: "@xsaas/saas-server/contracts/browser/bootstrap.ts", export: "bootstrapContract" },
    createContext: { module: "@xsaas/saas-server/composition/browser-bootstrap.ts", export: "createApplicationBrowserBootstrapContext" },
  },
  "database-inspector": {
    contract: databaseInspectorContract, module: "@xsaas/saas-server/runtime/http/browser/database-inspector.ts", router: "databaseInspectorRouter",
    contractSource: { module: "@xsaas/saas-server/contracts/browser/database-inspector.ts", export: "databaseInspectorContract" },
    contextProviders: { inspector: { module: "@xsaas/saas-server/composition/admin/database-inspector.ts", export: "createApplicationDatabaseInspector" } },
  },
  "account": {
    contract: accountContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/account.ts", export: "accountContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/account.ts", router: "accountRouter",
    onSuccess: { module: "@xsaas/saas-vinext/actions/completion/browser.ts", export: "completeAccountAction" },
    contextProviders: {
      account: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationAccountService" },
      apiKeys: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationApiKeyService" },
      apiKeyFeatureState: { module: "@xsaas/saas-server/composition/identity/api-key-availability.ts", export: "getApplicationApiKeyFeatureAvailability", async: true },
      oauth: { module: "@xsaas/saas-server/composition/identity/oauth.ts", export: "createApplicationOAuthService" },
    },
  },
  "admin-billing": {
    contract: adminBillingBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/admin-billing.ts", export: "adminBillingBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/admin-billing.ts", router: "adminBillingBrowserRouter",
    onSuccess: { module: "@xsaas/saas-vinext/actions/completion/browser.ts", export: "completeAdminBillingAction" },
    createContext: { module: "@xsaas/saas-server/composition/billing/administration.ts", export: "createBillingAdminActionContext" },
  },
  "admin-identity": {
    contract: adminIdentityContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/admin-identity.ts", export: "adminIdentityContract" },
    module: "@xsaas/saas-server/runtime/http/browser/operations/admin-identity.ts",
    router: "adminIdentityRouter",
    createContext: {
      module: "@xsaas/saas-server/composition/identity/native-identity.ts",
      export: "createNativeIdentityActionContext",
    },
  },
  "administration": {
    contract: administrationContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/administration.ts", export: "administrationContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/administration/index.ts", router: "administrationRouter",
    onSuccess: { module: "@xsaas/saas-vinext/actions/completion/browser.ts", export: "completeAdministrationAction" },
    contextProviders: {
      users: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationUserAdministration" },
      bans: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationAccountBanAdministration" },
      blocklist: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationBlockedEmailAdministration" },
      userCredentials: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationUserCredentialAdministration" },
      adminKeys: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationAdminApiKeyAdministration" },
      teamReads: { module: "@xsaas/saas-server/composition/teams/administration.ts", export: "createApplicationAdminTeamReader" },
      teams: { module: "@xsaas/saas-server/composition/teams/index.ts", export: "createApplicationTeamAdministration" },
      oauthApps: { module: "@xsaas/saas-server/composition/identity/oauth.ts", export: "createApplicationOAuthService" },
      adminOAuthGrants: { module: "@xsaas/saas-server/composition/identity/admin-oauth.ts", export: "createApplicationAdminOAuthGrants" },
      systemActions: { module: "@xsaas/saas-server/composition/admin/system.ts", export: "createApplicationAdminSystemActions" },
      actorId: { module: "@xsaas/saas-server/runtime/operation/operation.ts", export: "getOperationActorId", async: true, withOperation: true },
      updateFeatureOverride: { module: "@xsaas/app/config/features/store.ts", export: "updateFeatureOverride", value: true },
    },
  },
  "admin-promotions": {
    contract: adminPromotionsBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/admin-promotions.ts", export: "adminPromotionsBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/admin-promotions.ts", router: "adminPromotionsBrowserRouter",
    createContext: { module: "@xsaas/saas-server/composition/promotion/administration.ts", export: "createPromotionAdminOperationContext", async: true, withOperation: true },
  },
  "analytics-context": {
    contract: analyticsContextContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/analytics-context.ts", export: "analyticsContextContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/analytics-context.ts", router: "analyticsContextRouter",
    contextProviders: {
      analytics: { module: "@xsaas/saas-server/composition/analytics/index.ts", export: "createApplicationAnalytics" },
    },
  },
  "billing": {
    contract: billingBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/billing.ts", export: "billingBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/billing.ts", router: "billingBrowserRouter",
    contextProviders: {
      teamSubscriptions: { module: "@xsaas/saas-server/composition/teams/subscriptions.ts", export: "createApplicationTeamSubscriptionCommands" },
    },
  },
  "cms": {
    contract: cmsContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/cms.ts", export: "cmsContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/cms/index.ts", router: "cmsRouter",
    onSuccess: { module: "@xsaas/saas-vinext/actions/completion/browser.ts", export: "completeCmsAction" },
    contextProviders: {
      cms: { module: "@xsaas/saas-server/composition/cms/index.ts", export: "createApplicationHttpCmsService", serverActionFactory: { module: "@xsaas/saas-vinext/actions/application-cms.ts", export: "createFrameworkCmsService" } },
      images: { module: "@xsaas/saas-server/composition/cms/media/library.ts", export: "createApplicationCmsImageUploader" },
      actorId: { module: "@xsaas/saas-server/runtime/operation/operation.ts", export: "getOperationActorId", async: true, withOperation: true },
    },
  },
  "content": {
    contract: contentContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/content.ts", export: "contentContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/content/index.ts", router: "contentRouter",
    contextProviders: {
      docs: { module: "@xsaas/saas-server/composition/content/index.ts", export: "createApplicationDocsReader" },
      seo: { module: "@xsaas/saas-server/composition/seo/index.ts", export: "createApplicationSeoCheckService" },
    },
  },
  "feedback": {
    contract: feedbackBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/feedback.ts", export: "feedbackBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/feedback.ts", router: "feedbackBrowserRouter",
    contextProviders: {
      feedback: { module: "@xsaas/saas-server/composition/communications/feedback.ts", export: "createApplicationFeedbackService" },
    },
  },
  "feedback-admin": {
    contract: feedbackAdminBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/feedback-admin.ts", export: "feedbackAdminBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/feedback-admin.ts", router: "feedbackAdminBrowserRouter",
    contextProviders: {
      feedbackContacts: { module: "@xsaas/saas-server/composition/communications/feedback.ts", export: "createApplicationFeedbackService" },
    },
  },
  "identity": {
    contract: identityContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/identity.ts", export: "identityContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/identity.ts", router: "identityRouter",
    contextProviders: {
      auth: { module: "@xsaas/saas-server/composition/identity/auth.ts", export: "createApplicationAuth" },
      authActions: { module: "@xsaas/saas-server/runtime/http/browser/operation-auth.ts", export: "createOperationAuthActions", withOperation: true },
      registration: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationRegistrationPolicy" },
      teams: { module: "@xsaas/saas-server/composition/teams/index.ts", export: "createApplicationTeamService" },
      analytics: { module: "@xsaas/saas-server/composition/analytics/index.ts", export: "createApplicationAnalytics" },
    },
  },
  "mail-compose": {
    contract: mailComposeContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/mail-compose.ts", export: "mailComposeContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/mail-compose.ts", router: "mailComposeRouter",
    contextProviders: {
      mail: { module: "@xsaas/saas-server/composition/communications/email.ts", export: "createApplicationEmailService", member: "admin" },
    },
  },
  "notifications": {
    contract: notificationBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/notifications.ts", export: "notificationBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/notifications.ts", router: "notificationBrowserRouter",
    contextProviders: {
      notificationInbox: { module: "@xsaas/saas-server/composition/communications/notifications.ts", export: "createApplicationNotificationService", member: "inbox" },
    },
  },
  "oauth-consent": {
    contract: oauthConsentContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/oauth-consent.ts", export: "oauthConsentContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/oauth-consent.ts", router: "oauthConsentRouter",
    contextProviders: {
      oauth: { module: "@xsaas/saas-server/composition/identity/oauth.ts", export: "createApplicationOAuthService" },
      adminIdentity: { module: "@xsaas/saas-server/composition/identity/admin-identity.ts", export: "createApplicationAdminIdentity" },
    },
  },
  "preferences": {
    contract: preferencesContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/preferences.ts", export: "preferencesContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/preferences.ts", router: "preferencesRouter",
    contextProviders: {
      account: { module: "@xsaas/saas-server/composition/identity/locale.ts", export: "createApplicationLocalePreference" },
    },
  },
  "workspaces": {
    contract: workspaceBrowserContract, contractSource: { module: "@xsaas/saas-server/contracts/browser/workspaces.ts", export: "workspaceBrowserContract" }, module: "@xsaas/saas-server/runtime/http/browser/operations/workspaces.ts", router: "workspaceBrowserRouter",
    createContext: { module: "@xsaas/saas-server/composition/teams/index.ts", export: "createApplicationWorkspaceOperationContext", withOperation: true },
  },
};
