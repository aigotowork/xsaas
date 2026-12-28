/** @aiPurpose Supply isolated native team collaborators without framework or business-module mocks. */
import { vi } from "vitest";
import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import type { Workspace } from "@xsaas/saas-server/modules/workspaces/index.ts";
import type { TeamServiceDependencies } from "../contracts";
import type { TeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";

export const NOW = new Date("2026-01-01T00:00:00Z");

export function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return { id: "team_1", name: "Workspace", slug: "workspace", personalOwnerId: null, description: null, avatarUrl: null,
    createdAt: NOW, updatedAt: NOW, updateCounter: 0, settings: null, billingEmail: null, subscriptionPlanId: null,
    planExpiresAt: null, stripeCustomerId: null, stripeSubscriptionId: null, subscriptionStatus: null, subscriptionInterval: null,
    subscriptionAddonIds: null, cancelAtPeriodEnd: 0, trialUsedAt: null, ...overrides };
}

export function fixture(overrides: Partial<TeamRepo> = {}): TeamServiceDependencies {
  return {
    repo: {
      getTeamBySlug: vi.fn(async () => undefined), getTeam: vi.fn(async () => workspace()),
      getUserTeamCounts: vi.fn(async () => ({ teamsOwned: 0, teamsJoined: 0 })),
      createSharedTeamAtomically: vi.fn(async () => "created" as const), renameTeam: vi.fn<TeamRepo["renameTeam"]>(async ({ name }) => workspace({ name })),
      listUserMemberships: vi.fn(async () => []), listRoles: vi.fn(async () => []), findRolesByIds: vi.fn(async () => []),
      findRole: vi.fn(async () => undefined), listMembers: vi.fn(async () => []),
      listPendingTeamInvitations: vi.fn(async () => []), listPendingUserInvitations: vi.fn(async () => []),
      findMembership: vi.fn(async () => undefined), deleteMembership: vi.fn(async () => undefined),
      findInvitation: vi.fn(async () => undefined), findPendingInvitation: vi.fn(async () => undefined),
      replacePendingInvitation: vi.fn(async () => undefined), deleteInvitation: vi.fn(async () => undefined),
      insertInvitationWithinSeatCap: vi.fn(async () => "created" as const), markInvitationAccepted: vi.fn(async () => undefined),
      acceptInvitationAtomically: vi.fn(async () => "accepted" as const), reactivateMembershipAtomically: vi.fn(async () => true),
      revokePendingInvitation: vi.fn(async () => true), ...overrides,
    },
    access: {
      requireVerifiedEmail: vi.fn(async () => ({ userId: "u1", user: { id: "u1", email: "user@example.com", firstName: null, lastName: null } })),
      requireTeamPermission: vi.fn(async () => ({ userId: "u1", user: { id: "u1", email: "user@example.com", firstName: null, lastName: null } })),
      getActiveTeamMembership: vi.fn(async () => ({ teamId: "team_1", userId: "u1", kind: "shared" as const,
        roleId: SYSTEM_ROLES_ENUM.OWNER, roleName: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: true, permissions: Object.values(TEAM_PERMISSIONS) })),
      isTeamInAudience: () => true,
    },
    effects: { updateAllSessionsOfUser: vi.fn(async () => undefined), enqueueTeamSessionsRefresh: vi.fn(async () => undefined),
      syncStripeCustomerName: vi.fn(async () => undefined), recordAccountWorkspaceFact: vi.fn(async () => undefined) },
    invitations: { getSeats: vi.fn(async () => 5), isEmailBlocked: vi.fn(async () => false), assertEmailNotBlocked: vi.fn(async () => undefined),
      getInvitationCopy: vi.fn(async () => ({ locale: "en" as const, teamFallbackName: "workspace", teamOwnerFallback: "owner" })),
      sendInvitation: vi.fn(async () => undefined) },
    sharedCreationEnabled: () => true, now: () => NOW, randomId: () => "random", randomHex: () => "hex",
    generateInvitationToken: vi.fn(() => "raw-token"), hashInvitationToken: vi.fn(async () => "hashed-token"),
  };
}
