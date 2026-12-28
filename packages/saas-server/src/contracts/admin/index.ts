import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { mergeContractDomains } from "@xsaas/saas-server/contracts/domains.ts";
import { adminBlockedEmailContract } from "./blocked-emails";
import { adminCmsContract } from "./cms";
import { adminFeedbackContract } from "./feedback";
import { adminMailContract } from "./mail";
import { adminNotificationContract } from "./notifications";
import { adminOAuthAppContract } from "./oauth-apps";
import { adminPromotionContract } from "./promotion";
import { adminCmsSystemContract, adminSystemContract } from "./system";
import { adminTeamContract } from "./teams";
import { adminUserContract } from "./users";
export const adminContractDomains = {
  "blocked-emails": {
    contract: adminBlockedEmailContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/blocked-emails.ts", export: "adminBlockedEmailContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/blocked-emails.ts", router: "adminBlockedEmailRouter",
    contextProviders: {
      blocklist: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationBlockedEmailAdministration" },
      actorId: { module: "@xsaas/saas-server/runtime/operation/operation.ts", export: "getOperationActorId", async: true, withOperation: true },
    },
  },
  "cms": {
    contract: adminCmsContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/cms.ts", export: "adminCmsContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/cms.ts", router: "adminCmsRouter",
    enabled: CMS_ENABLED,
    contextProviders: {
      cms: { module: "@xsaas/saas-server/composition/cms/administration.ts", export: "createApplicationCmsAdministration" },
    },
  },
  "feedback": {
    contract: adminFeedbackContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/feedback.ts", export: "adminFeedbackContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/feedback.ts", router: "adminFeedbackRouter",
    contextProviders: {
      feedback: { module: "@xsaas/saas-server/composition/communications/feedback.ts", export: "createApplicationFeedbackService" },
    },
  },
  "mail": {
    contract: adminMailContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/mail.ts", export: "adminMailContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/mail.ts", router: "adminMailRouter",
    contextProviders: {
      mail: { module: "@xsaas/saas-server/composition/communications/email.ts", export: "createApplicationEmailService", member: "admin" },
    },
  },
  "notifications": {
    contract: adminNotificationContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/notifications.ts", export: "adminNotificationContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/notifications.ts", router: "adminNotificationRouter",
    contextProviders: {
      notifications: { module: "@xsaas/saas-server/composition/communications/notifications.ts", export: "createApplicationNotificationService", member: "admin" },
    },
  },
  "oauth-apps": {
    contract: adminOAuthAppContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/oauth-apps.ts", export: "adminOAuthAppContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/oauth-apps.ts", router: "adminOAuthAppRouter",
    contextProviders: {
      oauthApps: { module: "@xsaas/saas-server/composition/identity/oauth.ts", export: "createApplicationOAuthService" },
    },
  },
  "promotion": {
    contract: adminPromotionContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/promotion.ts", export: "adminPromotionContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/promotion.ts", router: "adminPromotionRouter",
    createContext: { module: "@xsaas/saas-server/composition/promotion/administration.ts", export: "createPromotionAdminOperationContext", async: true, withOperation: true },
  },
  "cms-system": {
    contract: adminCmsSystemContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/system.ts", export: "adminCmsSystemContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/system.ts", router: "adminCmsSystemRouter",
    enabled: CMS_ENABLED,
    contextProviders: {
      systemActions: { module: "@xsaas/saas-server/composition/admin/system.ts", export: "createApplicationAdminSystemActions" },
    },
  },
  "system": {
    contract: adminSystemContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/system.ts", export: "adminSystemContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/system.ts", router: "adminSystemRouter",
    contextProviders: {
      systemActions: { module: "@xsaas/saas-server/composition/admin/system.ts", export: "createApplicationAdminSystemActions" },
    },
  },
  "teams": {
    contract: adminTeamContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/teams.ts", export: "adminTeamContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/teams.ts", router: "adminTeamRouter",
    contextProviders: {
      teamBilling: { module: "@xsaas/saas-server/composition/teams/billing.ts", export: "createApplicationTeamBillingAdministration" },
      actorId: { module: "@xsaas/saas-server/runtime/operation/operation.ts", export: "getOperationActorId", async: true, withOperation: true },
    },
    onSuccess: { module: "@xsaas/saas-vinext/actions/completion/admin-teams.ts", export: "completeAdminTeamAction" },
  },
  "users": {
    contract: adminUserContract, contractSource: { module: "@xsaas/saas-server/contracts/admin/users.ts", export: "adminUserContract" }, module: "@xsaas/saas-server/runtime/http/admin/routes/users.ts", router: "adminUserRouter",
    contextProviders: {
      users: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationUserAdministration" },
      bans: { module: "@xsaas/saas-server/composition/identity/index.ts", export: "createApplicationAccountBanAdministration" },
      actorId: { module: "@xsaas/saas-server/runtime/operation/operation.ts", export: "getOperationActorId", async: true, withOperation: true },
    },
  },
};

export const adminContract = mergeContractDomains(adminContractDomains);
