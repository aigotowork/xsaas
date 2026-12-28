/** @aiPurpose Read live caller-visible workspaces without installing commands, invitations or their effects. */
import "server-only";
import { SYSTEM_ROLES_ENUM, SYSTEM_ROLE_PERMISSIONS } from "./policy/team-roles";
import { getWorkspaceKind, getWorkspacePermissions } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isMembershipCurrentlyActive } from "./policy/membership";
import { createCustomRoleNameResolver } from "./role-names";
import type { TeamAccess, TeamService } from "./contracts";
import type { TeamRepo } from "./repository/index";

export function createTeamCallerReader({ repo, access, now }: {
  repo: Pick<TeamRepo, "listUserMemberships" | "findRolesByIds">;
  access: Pick<TeamAccess, "requireVerifiedEmail" | "isTeamInAudience">;
  now(): Date;
}): Pick<TeamService, "getUserTeams" | "getTeamForCaller"> {
  const reader = {
    async getUserTeams() {
      const session = await access.requireVerifiedEmail();
      const memberships = await repo.listUserMemberships(session.userId);
      const active = memberships.filter((membership) => access.isTeamInAudience(membership.teamId) &&
        (getWorkspaceKind(membership.team) === "shared" || getWorkspacePermissions({
          personalOwnerId: membership.team.personalOwnerId, userId: session.userId, roleId: membership.roleId,
          isSystemRole: Boolean(membership.isSystemRole), permissions: SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLES_ENUM.OWNER],
        }).length > 0) && isMembershipCurrentlyActive({ ...membership, personalOwnerId: membership.team.personalOwnerId, now: now() }));
      const resolveRole = await createCustomRoleNameResolver({ repo, memberships: active.map((member) => ({ ...member, isSystemRole: Boolean(member.isSystemRole) })) });
      return active.map((member) => ({ id: member.team.id, kind: getWorkspaceKind(member.team), name: member.team.name,
        slug: member.team.slug, description: member.team.description, avatarUrl: member.team.avatarUrl,
        role: { id: member.roleId, name: member.isSystemRole ? member.roleId : resolveRole({ ...member, isSystemRole: false }) ?? "" } }));
    },
    async getTeamForCaller(teamId: string) {
      const team = (await reader.getUserTeams()).find((candidate) => candidate.id === teamId);
      if (!team) {
        throw new ActionError("NOT_FOUND", "No team with that id is visible to this credential.");
      }
      return team;
    },
  };
  return reader;
}
