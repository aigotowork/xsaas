/** @aiPurpose Own account persistence capabilities and their commit guarantees. */
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import type { ParsedEmailPattern, BlockedEmailKind } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import type { AdminBlockedEmail, AdminBlockedEmailPage, BanTargetTeam, UserBanEvent, CustomerKeyPage, CustomerKeyAuditPage, AdminApiKeySummary, CredentialMembership } from "@xsaas/saas-server/modules/account/administration/model.ts";

export interface BlockedEmailRepo {
  listBlockedEmails(input: { page: number; pageSize: number }): Promise<AdminBlockedEmailPage>;
  findPattern(input: { kind: BlockedEmailKind; value: string }): Promise<AdminBlockedEmail | undefined>;
  insert(input: ParsedEmailPattern & { reason: string | null; createdByUserId: string | null }): Promise<AdminBlockedEmail | undefined>;
  delete(input: { id: string }): Promise<boolean>;
  countMatching(input: ParsedEmailPattern): Promise<number>;
}

export interface AccountBanRepo {
  listUserBanEvents(input: { userId: string; limit?: number }): Promise<UserBanEvent[]>;
  findUser(input: { userId: string }): Promise<{ id: string; email: string | null; firstName: string | null; role: UserRole; bannedAt: Date | null } | undefined>;
  readOwnedAndMemberTeams(input: { userId: string }): Promise<{ ownedTeamIds: string[]; memberOnlyTeams: BanTargetTeam[] }>;
  listApiKeyIds(input: { userId: string }): Promise<{ id: string }[]>;
  listPendingInvitations(input: { userId: string }): Promise<{ id: string }[]>;
  revokeSentInvitations(input: { userId: string }): Promise<number>;
  readSubscriptionId(input: { teamId: string }): Promise<string | null>;
  finalizeEvent(input: { eventId: string; facts: { noticeQueuedAt?: Date; cancelledSubscriptionCount?: number } }): Promise<void>;
  readBanStamp(input: { userId: string }): Promise<Date | null>;
  flipBan(input: { userId: string; bannedAt: Date }): Promise<boolean>;
  liftBan(input: { userId: string }): Promise<boolean>;
  appendEvent(input: { userId: string; action: "ban" | "unban"; internalReason: string; externalReason: string | null; actorUserId: string | null }): Promise<{ id: string; createdAt: Date } | undefined>;
  readLatestCancellationCount(input: { userId: string }): Promise<number>;
}

export interface AdminApiKeyRepo {
  listUserScopes(input: { userId: string }): Promise<{ id: string; scopes: string[] }[]>;
  listCustomerKeys(input: AdminCustomerApiKeyQuery): Promise<CustomerKeyPage>;
  listCustomerKeyHistory(input: AdminCustomerApiKeyQuery): Promise<CustomerKeyPage>;
  readCustomerKeyAudit(input: { keyId: string; page: number }): Promise<CustomerKeyAuditPage>;
  findCustomerKey(input: { keyId: string; userId: string }): Promise<{ id: string; teamId: string | null } | undefined>;
}

export interface UserCredentialRepo {
  listUserApiKeys(input: { userId: string }): Promise<AdminApiKeySummary[]>;
  listUserTeamMemberships(input: { userId: string }): Promise<CredentialMembership[]>;
}
