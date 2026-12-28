/** @aiPurpose Filter retired team permissions through the current code-defined policy. */

import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";

const activeTeamPermissions = new Set<string>(Object.values(TEAM_PERMISSIONS));

/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Filter a permission set before granting or displaying team rights. */
export function filterActiveTeamPermissions(permissions: string[]): string[] {
  return permissions.filter((permission) => activeTeamPermissions.has(permission));
}
