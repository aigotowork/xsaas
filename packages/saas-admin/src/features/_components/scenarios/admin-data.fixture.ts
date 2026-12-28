/** @aiPurpose Keep representative safe DTOs shared by real account, workspace and credential scenes. */
import type { AdminApiKeySummary, AdminCustomerApiKey, AdminCustomerApiKeyWorkspace, AdminUserDetail, AdminUserPage, AdminBlockedEmailPage, AdminTeamMembership } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { AdminTeamHeader, AdminTeamMember, AdminTeamInvitation, AdminTeamPage } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import type { AdminBrowserSessionPage, AdminIdentityDiagnostics } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { TEAM_PLANS, type TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";

export const sceneDate = new Date("2030-06-15T12:00:00.000Z");
export const sceneUserId = "scene-user";
export const sceneTeamId = "scene-team";
const planId = Object.keys(TEAM_PLANS)[0] as TeamPlanId;

export const sceneUser = {
  id: sceneUserId, email: "operator@example.test", firstName: "Alex", lastName: "Rivera", name: "Alex Rivera",
  avatar: null, role: "user", emailVerified: true, emailVerifiedAt: sceneDate, signUpIpAddress: "192.0.2.10",
  createdAt: sceneDate, updatedAt: sceneDate, lastActiveAt: null, bannedAt: null,
  passkeys: [{ id: "scene-passkey", name: "Security key", aaguid: null, counter: 4, deviceType: "singleDevice", backedUp: false, createdAt: sceneDate }],
} satisfies AdminUserDetail;

export const sceneUsers = {
  users: [{ id: sceneUser.id, email: sceneUser.email, name: sceneUser.name, role: sceneUser.role, status: "active", createdAt: sceneDate, lastActiveAt: null, bannedAt: null },
    { id: "suspended-user", email: "review@example.test", name: null, role: "user", status: "active", createdAt: sceneDate, lastActiveAt: sceneDate, bannedAt: sceneDate }],
  totalCount: 2, page: 1, pageSize: 20, totalPages: 1,
} satisfies AdminUserPage;

export const sceneTeam = {
  id: sceneTeamId, kind: "shared", personalOwnerId: null,
  owners: [{ userId: sceneUserId, email: sceneUser.email, name: sceneUser.name }],
  name: "Support, Europe", slug: "support-europe", description: "Customer support workspace", planId,
  subscriptionStatus: null, createdAt: sceneDate, memberCount: 2, billingEmail: null, stripeCustomerId: null, stripeSubscriptionId: null,
} satisfies AdminTeamHeader;

export const sceneTeams = {
  teams: [{ ...sceneTeam, members: sceneTeam.owners }], totalCount: 1, page: 1, pageSize: 20, totalPages: 1,
} satisfies AdminTeamPage;

export const sceneMember = {
  membershipId: "scene-membership", userId: sceneUserId, email: sceneUser.email, name: sceneUser.name,
  roleId: SYSTEM_ROLES_ENUM.MEMBER, roleName: null, isSystemRole: true, isActive: true,
  joinedAt: sceneDate, expiresAt: null,
} satisfies AdminTeamMember;

export const sceneMembership = {
  membershipId: sceneMember.membershipId, kind: "shared", personalOwnerId: null, teamId: sceneTeamId,
  teamName: sceneTeam.name, teamSlug: sceneTeam.slug, roleId: sceneMember.roleId, roleName: null,
  isSystemRole: true, isActive: true, joinedAt: sceneDate,
} satisfies AdminTeamMembership;

export const sceneInvitation = {
  id: "scene-invitation", email: "invitee@example.test", roleId: SYSTEM_ROLES_ENUM.MEMBER, roleName: null,
  isSystemRole: true, createdAt: sceneDate, expiresAt: new Date("2030-06-22T12:00:00Z"),
} satisfies AdminTeamInvitation;

export const sceneKey = {
  id: "scene-key", name: "Support automation", keyPrefix: "sk_scene", last4: "1234", scopes: ["teams:read"],
  teamId: sceneTeamId, teamName: sceneTeam.name, createdAt: sceneDate, lastUsedAt: null, expiresAt: null,
} satisfies AdminApiKeySummary;

export const sceneCustomerKey = {
  rowId: "scene-key-row", id: sceneKey.id, name: sceneKey.name, keyPrefix: sceneKey.keyPrefix, last4: sceneKey.last4,
  userId: sceneUserId, ownerLabel: sceneUser.email, teamId: sceneTeamId, teamLabel: sceneTeam.name,
  scopes: sceneKey.scopes, createdAt: sceneDate, lastUsedAt: null, expiresAt: null, revokedAt: null, status: "active",
} satisfies AdminCustomerApiKey;

export const sceneKeyWorkspace = {
  items: [sceneCustomerKey], totalCount: 1, page: 1, pageSize: 20, featureState: "enabled", audit: null,
} satisfies AdminCustomerApiKeyWorkspace;

export const sceneSessions = {
  items: [{ id: "scene-session", createdAt: sceneDate, updatedAt: sceneDate, expiresAt: new Date("2030-07-15T12:00:00Z"), ipAddress: "192.0.2.10", userAgent: "Firefox on Linux (fixture)" }],
  page: 1, hasMore: false, capturedAt: sceneDate,
} satisfies AdminBrowserSessionPage;

export const sceneDiagnostics = {
  events: [{ id: "scene-auth-event", name: "login", method: "password", occurredAt: sceneDate }],
  emails: [{ id: "scene-email", type: "email-verification", createdAt: sceneDate, acceptedAt: sceneDate, submission: "accepted", delivery: "unobserved", failureCode: null }],
  eventsTruncated: true, emailsTruncated: false, capturedAt: sceneDate,
} satisfies AdminIdentityDiagnostics;

export const sceneBlocklist = {
  entries: [{ id: "scene-restriction", kind: "domain", value: "example.test", pattern: "*@example.test", reason: "Registration review", createdByUserId: sceneUserId, createdAt: sceneDate }],
  totalCount: 1, page: 1, pageSize: 20, totalPages: 1,
} satisfies AdminBlockedEmailPage;
