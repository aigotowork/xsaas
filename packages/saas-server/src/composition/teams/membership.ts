/** @aiPurpose Share authoritative live team membership rules between authorization and atomic recipient selection. */
import "server-only";

import { readInRequestScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";

import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { isMembershipCurrentlyActive } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import { resolveMembershipPermissions } from "@xsaas/saas-server/modules/teams/policy/role-permissions.ts";
import { getWorkspaceKind, getWorkspacePermissions } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import type { ActiveTeamMembership } from "@xsaas/saas-server/modules/teams/model/index.ts";

const MEMBERSHIP_READS = Symbol("team-membership-reads");

async function readActiveTeamMembership({ teamId, userId }: { teamId: string; userId: string }): Promise<ActiveTeamMembership | null> {
  const db = getDB();

  const membership = await db.query.teamMembershipTable.findFirst({
    where: { teamId, userId },
    with: { team: { columns: { personalOwnerId: true } } },
  });

  if (!membership) {
    return null;
  }

  if (!isMembershipCurrentlyActive({
    isActive: membership.isActive,
    expiresAt: membership.expiresAt,
    personalOwnerId: membership.team.personalOwnerId,
  })) {
    return null;
  }

  const isSystemRole = !!membership.isSystemRole;

  // Only fetch the custom role row when needed, and scope it to the team so a role from
  // another team can never satisfy this membership.
  const customRole = isSystemRole
    ? null
    : await db.query.teamRoleTable.findFirst({
        where: { id: membership.roleId, teamId },
      });

  const { roleName, permissions: rolePermissions } = resolveMembershipPermissions({
    isSystemRole,
    roleId: membership.roleId,
    teamId,
    customRole: customRole ?? null,
  });

  const kind = getWorkspaceKind(membership.team);
  const permissions = getWorkspacePermissions({
    personalOwnerId: membership.team.personalOwnerId,
    userId,
    roleId: membership.roleId,
    isSystemRole,
    permissions: rolePermissions,
  });

  if (kind === "personal" && permissions.length === 0) {
    return null;
  }

  return {
    teamId,
    kind,
    userId,
    roleId: membership.roleId,
    isSystemRole,
    roleName,
    permissions,
  };
}

// Only readonly invocations deduplicate; a mutation must see revocation and role writes.
export function getActiveTeamMembership({
  teamId,
  userId,
}: {
  teamId: string;
  userId: string;
}): Promise<ActiveTeamMembership | null> {
  const reads = readInRequestScope({ key: MEMBERSHIP_READS, read: () => new Map<string, Promise<ActiveTeamMembership | null>>() });
  const key = JSON.stringify([teamId, userId]);
  let membership = reads.get(key);
  if (!membership) {
    membership = readActiveTeamMembership({ teamId, userId });
    reads.set(key, membership);
  }
  return membership;
}
