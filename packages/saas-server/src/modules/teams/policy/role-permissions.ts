/** @aiPurpose Resolve native membership roles without granting a foreign or missing custom role. */
import { SYSTEM_ROLE_PERMISSIONS, type SystemRole } from "./team-roles";
import { filterActiveTeamPermissions } from "./permissions";

export function resolveMembershipPermissions({ isSystemRole, roleId, teamId, customRole }: {
  isSystemRole: boolean;
  roleId: string;
  teamId: string;
  customRole: { name: string; permissions: string[]; teamId: string } | null;
}): { roleName: string; permissions: string[] } {
  if (isSystemRole) {
    const permissions = Object.hasOwn(SYSTEM_ROLE_PERMISSIONS, roleId) ? SYSTEM_ROLE_PERMISSIONS[roleId as SystemRole] : [];
    return { roleName: roleId, permissions: [...permissions] };
  }
  if (!customRole || customRole.teamId !== teamId) {
    return { roleName: "", permissions: [] };
  }
  return { roleName: customRole.name, permissions: filterActiveTeamPermissions(customRole.permissions) };
}
