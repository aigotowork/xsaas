/** @aiPurpose Read current account and workspace identity through native repository capabilities. */
import "server-only";
import type { SessionIdentityRepo } from "../repository/index";
import type { SessionUser } from "@xsaas/saas-server/modules/account/model.ts";
import type { SessionTeam } from "./model";
import type { PersonalWorkspaceService, PersonalWorkspaceOwner } from "@xsaas/saas-server/modules/workspaces/index.ts";
import { getWorkspaceKind, getWorkspacePermissions } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { isMembershipCurrentlyActive, resolveMembershipPermissions } from "@xsaas/saas-server/modules/teams/policy/index.ts";

export { requireNormalizedTeamActorEmail as requireNormalizedSessionEmail } from "@xsaas/saas-server/modules/teams/policy/email.ts";

export interface SessionIdentityReader {
  getUserFromDB(userId: string): Promise<SessionUser | undefined>;
  getUserTeamsWithPermissions(userId: string): Promise<SessionTeam[]>;
}

export interface SessionIdentityDependencies {
  repo: SessionIdentityRepo;
  workspaces: Pick<PersonalWorkspaceService, "ensurePersonalWorkspace">;
  owner?: PersonalWorkspaceOwner;
}

/** Required request readers also serve bearer cache misses; never retain their D1 session globally. */
export function createSessionIdentityReader({ repo, workspaces, owner }: SessionIdentityDependencies): SessionIdentityReader {
  return {
    getUserFromDB: (userId) => repo.findUser({ userId }),
    getUserTeamsWithPermissions: (userId) => readUserTeams({ userId, repo, workspaces, owner }),
  };
}

async function readUserTeams({ userId, repo, workspaces, owner }: SessionIdentityDependencies & { userId: string }): Promise<SessionTeam[]> {
  await workspaces.ensurePersonalWorkspace(owner ? { userId, owner } : { userId });
  const userTeamMemberships = await repo.listMemberships({ userId });
  const activeMemberships = userTeamMemberships.filter((membership) => isMembershipCurrentlyActive({
    isActive: membership.isActive, expiresAt: membership.expiresAt, personalOwnerId: membership.team.personalOwnerId,
  }));
  const customRoleIds = Array.from(new Set(activeMemberships.filter((membership) => !membership.isSystemRole).map((membership) => membership.roleId)));
  const customRoles = await repo.listCustomRoles({ ids: customRoleIds });
  const customRoleById = new Map(customRoles.map((role) => [role.id, role]));

  return activeMemberships.flatMap((membership) => {
    const customRole = membership.isSystemRole ? null : customRoleById.get(membership.roleId) ?? null;
    const { roleName, permissions: rolePermissions } = resolveMembershipPermissions({
      isSystemRole: !!membership.isSystemRole, roleId: membership.roleId, teamId: membership.teamId, customRole,
    });
    const kind = getWorkspaceKind({ personalOwnerId: membership.team.personalOwnerId });
    const permissions = getWorkspacePermissions({
      personalOwnerId: membership.team.personalOwnerId, userId, roleId: membership.roleId,
      isSystemRole: !!membership.isSystemRole, permissions: rolePermissions,
    });
    if (kind === "personal" && permissions.length === 0) {
      return [];
    }
    return [{
      id: membership.teamId, kind, name: membership.team.name, slug: membership.team.slug,
      role: { id: membership.roleId, name: roleName, isSystemRole: !!membership.isSystemRole }, permissions,
      planId: membership.team.subscriptionPlanId ?? null, subscriptionStatus: membership.team.subscriptionStatus ?? null,
    }];
  });
}
