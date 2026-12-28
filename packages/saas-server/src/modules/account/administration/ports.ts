import type { AccountBanRepo, AdminApiKeyRepo, UserCredentialRepo } from "@xsaas/saas-server/modules/account/repository/index.ts";
/** @aiPurpose State account administration's persistence and cross-domain effects. */
import type { ApiKeyMaintenance, ApiKeyService } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { OAuthGrants } from "@xsaas/saas-server/modules/oauth/index.ts";
import type { TransactionalEmailSender } from "@xsaas/saas-server/modules/email/index.ts";
import type { TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import type { SchedulerService } from "@xsaas/saas-server/modules/scheduler/index.ts";
import type { TeamBillingAdministration } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";

import type { AdminApiKeyAdministration } from "./contracts";

export interface UserAdministrationEffects {
  revokeInternalApiKeysForUser: AdminApiKeyAdministration["revokeInternalApiKeysForUser"];
  revokeInternalOAuthGrantsForUser: OAuthGrants["revokeInternalOAuthGrantsForUser"];
  refreshSessions(input: { userId: string }): Promise<void>;
}

export interface AccountBanBilling extends Pick<TeamBillingAdministration, "getTeamBillingRisk" | "cancelTeamSubscriptionAsAdmin">,
  Pick<SchedulerService, "enqueueBillingCancelSubscription"> {}
export interface AccountBanSessions {
  deleteAll(input: { userId: string }): Promise<void>;
  refresh(input: { userId: string }): Promise<void>;
  purgePrincipalCaches(input: { userId: string }): Promise<void>;
}
export interface AccountBanDependencies {
  repo: AccountBanRepo;
  keys: ApiKeyMaintenance;
  oauth: Pick<OAuthGrants, "listConnectedAppsForUser" | "revokeAllOAuthGrantsForUser">;
  billing: AccountBanBilling;
  sessions: AccountBanSessions;
  mailer: Pick<TransactionalEmailSender, "sendBanNoticeEmail" | "sendUnbanNoticeEmail">;
  now: () => Date;
}

export interface AccountAdministrationAccess {
  requireAdmin(): Promise<unknown>;
  requireLiveBrowserAdmin(): Promise<string>;
}
export interface AdminApiKeyDependencies {
  repo: AdminApiKeyRepo;
  access: AccountAdministrationAccess;
  keys: ApiKeyService;
  maintenance: ApiKeyMaintenance;
  readFeature: () => Promise<boolean>;
  now: () => Date;
}

export interface UserCredentialDependencies {
  repo: UserCredentialRepo;
  access: AccountAdministrationAccess;
  oauth: Pick<OAuthGrants, "listConnectedAppsForUser" | "revokeConnectedAppForUser">;
  teams: Pick<TeamAdministration, "deleteTeamMembership" | "createCustomRoleNameResolver">;
  customerKeys: Pick<AdminApiKeyAdministration, "revokeCustomerApiKey">;
}
