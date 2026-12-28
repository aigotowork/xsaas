/** @aiPurpose Resolve invitation grants and prevent privilege escalation using live membership. */
import "server-only";
import { SYSTEM_ROLES_ENUM, SYSTEM_ROLE_PERMISSIONS, TEAM_PERMISSIONS, type SystemRole } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { filterActiveTeamPermissions } from "../policy/permissions";
import type { TeamAccess } from "../contracts";
import type { TeamActor } from "../model/index";

import type { TeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";

interface ResolvedInvitationRole { roleId: string; isSystemRole: boolean; permissions: string[] }

/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Resolve a team-owned grant before writing or accepting an invitation. */
export async function resolveInvitationRole({ repo, teamId, roleId, isSystemRole }: {
  repo: TeamRepo; teamId: string; roleId: string; isSystemRole: boolean;
}): Promise<ResolvedInvitationRole> {
  if (isSystemRole) {
    if (roleId === SYSTEM_ROLES_ENUM.OWNER) {
      throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorOwnerViaInvite" });
    }
    const permissions = Object.hasOwn(SYSTEM_ROLE_PERMISSIONS, roleId) ? SYSTEM_ROLE_PERMISSIONS[roleId as SystemRole] : undefined;
    if (!permissions) {
      throw new ActionError("BAD_REQUEST", { key: "Client.Dashboard.Teams.errorInvalidRole" });
    }
    return { roleId, isSystemRole: true, permissions: [...permissions] };
  }
  const role = await repo.findRole({ teamId, roleId });
  if (!role) {
    throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.errorRoleNotFound" });
  }
  return { roleId: role.id, isSystemRole: false, permissions: filterActiveTeamPermissions(role.permissions) };
}

/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Call after invite authorization; escalation checks use current membership. */
export async function requirePermissionToAssignRole({ access, session, teamId, role }: {
  access: TeamAccess; session: TeamActor; teamId: string; role: ResolvedInvitationRole;
}): Promise<void> {
  if (role.isSystemRole && role.roleId === SYSTEM_ROLES_ENUM.MEMBER) {
    return;
  }
  const membership = await access.getActiveTeamMembership({ teamId, userId: session.user.id });
  const permissions = new Set(membership?.permissions ?? []);
  if (!permissions.has(TEAM_PERMISSIONS.ASSIGN_ROLES) && !permissions.has(TEAM_PERMISSIONS.CHANGE_MEMBER_ROLES)) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorNoPermissionAssignRole" });
  }
  if (!role.permissions.every((permission) => permissions.has(permission))) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorCannotAssignPermissions" });
  }
}
