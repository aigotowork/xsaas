/** @aiPurpose Expose trusted account administration contracts, policies and adapters. */
export type { UserAdministration, AdminUserQuery, AdminUserSummary, AdminUserPage, AdminUserDetail, AdminUserPasskey, BlockedEmailAdministration, AdminBlockedEmail, AdminBlockedEmailPage, AccountBanAdministration, BanTargetTeam, UserBanImpact, UserBanEvent, BanNoticeOutcome, BanCleanupCounts, BanUserResult, UnbanUserResult, AdminApiKeyAdministration, AdminCustomerApiKey, AdminCustomerApiKeyWorkspace, CustomerKeyStatus, CustomerKeyPage, CustomerKeyAuditPage, CustomerKeyAuditEvent, UserCredentialAdministration, AdminUserCredentials, AdminApiKeySummary, AdminTeamMembership } from "./contracts";
export type { UserAdministrationEffects, AccountBanDependencies, AccountBanBilling, AccountBanSessions, AccountAdministrationAccess, AdminApiKeyDependencies, UserCredentialDependencies } from "./ports";
export { createUserAdministration } from "./users";
export { createBlockedEmailAdministration } from "./blocked-emails";
export { createAccountBanAdministration } from "./ban";
export { createAdminApiKeyAdministration } from "./api-keys";
export { createUserCredentialAdministration } from "./credentials";

export type { ScopeOption } from "./contracts";
