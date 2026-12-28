/** @aiPurpose Define trusted account administration and its safe staff projections. */
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { CreateBlockedEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-blocked-emails.schema.ts";
import type { BanUserSchema, UnbanUserSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import type { ApiKeySummary, CreatedApiKey } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { CreateAdminApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-api-key.schema.ts";
import type { AdminCustomerApiKeyQuery, RevokeCustomerApiKeyInput } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";

/** The caller supplies a capability only after its browser or bearer administration guard. */
export interface UserAdministration {
  listAdminUsers(input: AdminUserQuery): Promise<AdminUserPage>;
  getAdminUserSummary(input: { userId: string }): Promise<AdminUserSummary>;
  getAdminUserDetail(input: { userId: string }): Promise<AdminUserDetail>;
  setUserRole(input: { userId: string; role: UserRole }): Promise<AdminUserSummary>;
}

export interface BlockedEmailAdministration {
  listBlockedEmails(input: { page: number; pageSize: number }): Promise<AdminBlockedEmailPage>;
  createBlockedEmail(input: CreateBlockedEmailSchema & { createdByUserId: string | null }): Promise<AdminBlockedEmail>;
  deleteBlockedEmail(input: { id: string }): Promise<{ success: true }>;
  countUsersMatchingPattern(input: { pattern: string }): Promise<number>;
}

export interface AccountBanAdministration {
  getUserBanImpact(input: { userId: string }): Promise<UserBanImpact>;
  listUserBanEvents(input: { userId: string; limit?: number }): Promise<UserBanEvent[]>;
  banUser(input: Omit<BanUserSchema, "alsoBlockEmail"> & { actorUserId: string | null }): Promise<BanUserResult>;
  unbanUser(input: UnbanUserSchema & { actorUserId: string | null }): Promise<UnbanUserResult>;
}

export interface AdminApiKeyAdministration {
  createAdminApiKey(input: CreateAdminApiKeySchema): Promise<CreatedApiKey>;
  listAdminApiKeys(): Promise<ApiKeySummary[]>;
  revokeAdminApiKey(input: { keyId: string }): Promise<void>;
  revokeInternalApiKeysForUser(input: { userId: string }): Promise<number>;
  getAdminCustomerApiKeys(input: AdminCustomerApiKeyQuery): Promise<AdminCustomerApiKeyWorkspace>;
  revokeCustomerApiKey(input: RevokeCustomerApiKeyInput): Promise<{ success: true; userId: string; teamId: string | null }>;
  getAdminApiKeyFeatureState(): Promise<AdminCustomerApiKeyWorkspace["featureState"]>;
}

export interface UserCredentialAdministration {
  getUserCredentials(input: { userId: string }): Promise<AdminUserCredentials>;
  revokeUserConnectedApp(input: { userId: string; grantId: string }): Promise<{ success: true }>;
  revokeUserApiKey(input: RevokeCustomerApiKeyInput): Promise<{ success: true; teamId: string | null }>;
  removeUserFromTeam(input: { userId: string; teamId: string }): Promise<{ success: true }>;
}

import type { BanUserResult, UnbanUserResult, AdminCustomerApiKeyWorkspace, AdminUserCredentials, AdminUserSummary, AdminUserPage, AdminUserDetail, AdminUserQuery, AdminBlockedEmail, AdminBlockedEmailPage, UserBanImpact, UserBanEvent } from "./model";
export type { BanNoticeOutcome, BanCleanupCounts, BanUserResult, UnbanUserResult, CustomerKeyStatus, AdminCustomerApiKey, CustomerKeyPage, CustomerKeyAuditPage, CustomerKeyAuditEvent, AdminCustomerApiKeyWorkspace, AdminApiKeySummary, AdminTeamMembership, AdminUserCredentials, ScopeOption, AdminUserSummary, AdminUserPage, AdminUserDetail, AdminUserPasskey, AdminUserQuery, AdminBlockedEmail, AdminBlockedEmailPage, BanTargetTeam, UserBanImpact, UserBanEvent } from "./model";
