/** @aiPurpose Define trusted account administration and its safe staff projections. */
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { BlockedEmailKind } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";

import type { TeamBillingRisk } from "@xsaas/saas-server/modules/administration/team-billing-admin/contracts.ts";
import type { ConnectedApp } from "@xsaas/saas-server/modules/oauth/contracts.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import type { ApiKeyAuditEventInput } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import type { ApiKeyFeatureAvailability } from "@xsaas/saas-server/modules/api-keys/contracts.ts";

export type BanNoticeOutcome = "queued" | "queue-failed" | "not-requested" | "no-email-address";

export interface BanCleanupCounts {
  revokedApiKeyCount: number;
  revokedGrantCount: number;
  revokedInvitationCount: number;
  cancelledSubscriptionCount: number;
  /** Teams whose subscription neither Stripe nor the retry queue accepted. Staff cancel by hand. */
  subscriptionCancellationFailedCount: number;
}

export interface BanUserResult extends BanCleanupCounts {
  userId: string;
  /** The address the notice went to, or would have; the caller's blocklist follow-up reuses it. */
  email: string | null;
  bannedAt: Date;
  /** True when the account was already banned: no second event row and no second notice. */
  alreadyBanned: boolean;
  noticeOutcome: BanNoticeOutcome;
}

export interface UnbanUserResult {
  userId: string;
  /** True when the account was not banned: nothing was written and nothing was sent. */
  wasNotBanned: boolean;
  /** Read from the latest `ban` event, so the notice can tell the truth about billing. */
  cancelledSubscriptionCount: number;
  noticeOutcome: BanNoticeOutcome;
}

export type CustomerKeyStatus = "active" | "expired" | "revoked";

export interface AdminCustomerApiKey {
  rowId: string;
  id: string;
  name: string | null;
  keyPrefix: string | null;
  last4: string | null;
  userId: string | null;
  ownerLabel: string | null;
  teamId: string | null;
  teamLabel: string | null;
  scopes: string[];
  createdAt: Date | null;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  status: CustomerKeyStatus;
}

export interface CustomerKeyPage {
  items: AdminCustomerApiKey[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface CustomerKeyAuditPage {
  keyId: string;
  events: CustomerKeyAuditEvent[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface CustomerKeyAuditEvent extends Omit<ApiKeyAuditEventInput, "keyId" | "userId" | "keyName" | "keyPrefix" | "last4" | "keyCreatedAt"> {
  id: string;
  keyId: string | null;
  userId: string | null;
  keyName: string | null;
  keyPrefix: string | null;
  last4: string | null;
  keyCreatedAt: string | null;
  occurredAt: string;
}

export interface AdminCustomerApiKeyWorkspace extends CustomerKeyPage {
  featureState: ApiKeyFeatureAvailability;
  audit: CustomerKeyAuditPage | null;
}

export interface AdminApiKeySummary {
  id: string;
  name: string;
  keyPrefix: string;
  last4: string;
  scopes: string[];
  teamId: string | null;
  teamName: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
}

export interface AdminTeamMembership {
  membershipId: string;
  kind: WorkspaceKind;
  personalOwnerId: string | null;
  teamId: string;
  teamName: string;
  teamSlug: string;
  roleId: string;
  /** Set only for a custom role; system roles are labelled from `roleId` at the render site. */
  roleName: string | null;
  isSystemRole: boolean;
  isActive: boolean;
  joinedAt: Date | null;
}

export interface AdminUserCredentials {
  connectedApps: ConnectedApp[];
  apiKeys: AdminApiKeySummary[];
  teams: AdminTeamMembership[];
}

export interface ScopeOption { name: string; description: string }

export interface AdminUserSummary {
  id: string;
  email: string | null;
  name: string | null;
  role: UserRole;
  /**
   * Email verification, and only that. Deliberately NOT widened to mean "banned": it is already
   * published in `adminUserSchema`, so adding a field is compatible and redefining one is not.
   */
  status: "active" | "inactive";
  createdAt: Date;
  lastActiveAt: Date | null;
  /** Set = suspended. Takes precedence over `status` wherever both are shown. */
  bannedAt: Date | null;
}

export interface AdminUserPage {
  users: AdminUserSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminUserDetail {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  avatar: string | null;
  role: UserRole;
  name: string | null;
  emailVerified: boolean | null;
  emailVerifiedAt: Date | null;
  signUpIpAddress: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastActiveAt: Date | null;
  bannedAt: Date | null;
  passkeys: AdminUserPasskey[];
}

export interface AdminUserPasskey {
  id: string;
  aaguid: string | null;
  counter: number;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: Date;
}

export interface AdminUserQuery { page: number; pageSize: number; emailFilter?: string; bannedOnly?: boolean }

export interface AdminBlockedEmail {
  id: string;
  kind: BlockedEmailKind;
  value: string;
  pattern: string;
  reason: string | null;
  createdByUserId: string | null;
  createdAt: Date;
}

export interface AdminBlockedEmailPage {
  entries: AdminBlockedEmail[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BanTargetTeam {
  teamId: string;
  teamName: string;
  teamSlug: string;
}

export interface UserBanImpact {
  userId: string;
  email: string | null;
  /** Banning an admin is refused; the card shows why rather than offering a button that fails. */
  isAdmin: boolean;
  isBanned: boolean;
  /** Every key row the user holds, which is exactly the set the ban deletes. */
  apiKeyCount: number;
  connectedAppCount: number;
  pendingInvitationCount: number;
  /** Teams whose subscription the ban cancels, with the billing consequences spelled out. */
  ownedTeams: TeamBillingRisk[];
  /** Teams the user only belongs to. Listed so staff can see the ban reached no further. */
  memberOnlyTeams: BanTargetTeam[];
}

export interface UserBanEvent {
  id: string;
  action: "ban" | "unban";
  internalReason: string;
  externalReason: string | null;
  actorUserId: string | null;
  /** The actor's name (or email) at read time; null when the actor row is gone or has neither. */
  actorName: string | null;
  noticeQueuedAt: Date | null;
  cancelledSubscriptionCount: number | null;
  createdAt: Date;
}

export interface CredentialMembership {
  id: string;
  teamId: string;
  roleId: string;
  isSystemRole: boolean;
  isActive: number;
  joinedAt: Date | null;
  expiresAt: Date | null;
  team: { name: string; slug: string; personalOwnerId: string | null };
}
