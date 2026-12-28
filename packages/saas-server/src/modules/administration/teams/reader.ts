/** @aiPurpose Apply staff workspace projection policy over trusted repository reads. */
import "server-only";
import { DEFAULT_PLAN_ID } from "@xsaas/app/config/constants/plans.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { RoleBearingMembership } from "@xsaas/saas-server/modules/teams/index.ts";
import { isMembershipCurrentlyActive } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import type { AdminTeamApiKey, AdminTeamHeader, AdminTeamInvitation, AdminTeamListInput, AdminTeamMember,
  AdminTeamPage, AdminTeamSectionList } from "./model/index";
import type { AdminTeamReader, AdminTeamReaderDependencies } from "./contracts";
import { toDisplayName } from "./model/index";

const TEAM_MEMBERS_MAX = 500;
const TEAM_INVITATIONS_MAX = 100;
const TEAM_API_KEYS_MAX = 100;

/** @aiPurpose Create staff projections with explicit persistence, role resolution and time. */
export function createAdminTeamReader({ repo, roles, now }: AdminTeamReaderDependencies): AdminTeamReader {
  return { listAdminTeams, getAdminTeamHeader, listTeamMembers, listTeamInvitations, listTeamApiKeys };

  async function listAdminTeams({ page, pageSize, search }: AdminTeamListInput): Promise<AdminTeamPage> {
    const { items, totalCount } = await repo.listTeams({ offset: (page - 1) * pageSize, limit: pageSize, search });
    return {
      teams: items.map((team) => ({
        id: team.id,
        kind: getWorkspaceKind(team),
        personalOwnerId: team.personalOwnerId,
        owners: team.owners,
        name: team.name,
        slug: team.slug,
        description: team.description,
        planId: team.subscriptionPlanId ?? DEFAULT_PLAN_ID,
        subscriptionStatus: team.subscriptionStatus,
        createdAt: team.createdAt,
        memberCount: team.memberCount,
        members: team.members,
      })),
      totalCount, page, pageSize, totalPages: Math.ceil(totalCount / pageSize),
    };
  }

  async function getAdminTeamHeader({ teamId }: { teamId: string }): Promise<AdminTeamHeader> {
    const team = await repo.getTeamHeader({ teamId });
    if (!team) {
      throw new ActionError("NOT_FOUND", "Team not found");
    }
    return {
      id: team.id,
      kind: getWorkspaceKind(team),
      personalOwnerId: team.personalOwnerId,
      owners: team.owners,
      name: team.name,
      slug: team.slug,
      description: team.description,
      planId: team.subscriptionPlanId ?? DEFAULT_PLAN_ID,
      subscriptionStatus: team.subscriptionStatus,
      createdAt: team.createdAt,
      memberCount: team.memberCount,
      billingEmail: team.billingEmail,
      stripeCustomerId: team.stripeCustomerId,
      stripeSubscriptionId: team.stripeSubscriptionId,
    };
  }

  async function listTeamMembers({ teamId }: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamMember>> {
    const records = await repo.listTeamMembers({ teamId, limit: TEAM_MEMBERS_MAX + 1 });
    const roleMembers: RoleBearingMembership[] = records.map((member) => ({
      teamId: member.teamId, roleId: member.roleId, isSystemRole: Boolean(member.isSystemRole),
    }));
    const resolveRoleName = await roles.createCustomRoleNameResolver(roleMembers);
    const readTime = now();
    const members = records.map((member) => {
      const role = { teamId: member.teamId, roleId: member.roleId, isSystemRole: Boolean(member.isSystemRole) };
      return {
        membershipId: member.membershipId, userId: member.userId, email: member.email, name: toDisplayName(member),
        roleId: member.roleId, roleName: resolveRoleName(role), isSystemRole: role.isSystemRole,
        isActive: isMembershipCurrentlyActive({ isActive: member.isActive, expiresAt: member.expiresAt,
          personalOwnerId: member.personalOwnerId, now: readTime }),
        joinedAt: member.joinedAt, expiresAt: member.expiresAt,
      };
    });
    return toSectionList({ rows: members, max: TEAM_MEMBERS_MAX });
  }

  async function listTeamInvitations({ teamId }: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamInvitation>> {
    const records = await repo.listTeamInvitations({ teamId, now: now(), limit: TEAM_INVITATIONS_MAX + 1 });
    const roleMembers: RoleBearingMembership[] = records.map((invitation) => ({
      teamId: invitation.teamId, roleId: invitation.roleId, isSystemRole: Boolean(invitation.isSystemRole),
    }));
    const resolveRoleName = await roles.createCustomRoleNameResolver(roleMembers);
    return toSectionList({ rows: records.map((invitation) => ({
      id: invitation.id, email: invitation.email, roleId: invitation.roleId,
      roleName: resolveRoleName({ ...invitation, isSystemRole: Boolean(invitation.isSystemRole) }),
      isSystemRole: Boolean(invitation.isSystemRole), createdAt: invitation.createdAt, expiresAt: invitation.expiresAt,
    })), max: TEAM_INVITATIONS_MAX });
  }

  async function listTeamApiKeys({ teamId }: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamApiKey>> {
    const rows = await repo.listTeamApiKeys({ teamId, now: now(), limit: TEAM_API_KEYS_MAX + 1 });
    return toSectionList({ rows, max: TEAM_API_KEYS_MAX });
  }
}

function toSectionList<TItem>({ rows, max }: { rows: TItem[]; max: number }): AdminTeamSectionList<TItem> {
  return { items: rows.slice(0, max), hasMore: rows.length > max };
}
