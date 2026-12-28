/** @aiPurpose Identify the authorization boundary shared by Product reads and Admin lifetimes. */
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";

/** @aiPurpose Keep unchanged session checks from invalidating private reads. @aiUsage Compare before publishing results or retaining a router; ordinary profile updates preserve the boundary. */
export function sessionAuthorityBoundary(session: SessionValidationResult): string {
  if (!session) {
    return "anonymous";
  }
  const teams = session.teams?.map((team) => ({ id: team.id, kind: team.kind, roleId: team.role.id, systemRole: team.role.isSystemRole, permissions: [...team.permissions].sort() }))
    .sort((left, right) => left.id.localeCompare(right.id));
  return JSON.stringify([session.id, session.user.id, session.user.role, session.user.emailVerified, session.selectedTeam, teams]);
}
