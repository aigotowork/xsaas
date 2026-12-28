/** @aiPurpose Map authoritative live membership rules to SQL for atomic storage operations. */
import "server-only";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { teamMembershipTable, teamTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";

/** @aiPurpose Select the same live members and permanent personal owner inside atomic SQL. @aiUsage Join team_membership to team before using this predicate; now is the publication boundary. */
export function getActiveMembershipSql({ now }: { now: Date }) {
  return and(
    eq(teamMembershipTable.isActive, 1),
    or(
      and(isNull(teamTable.personalOwnerId), or(isNull(teamMembershipTable.expiresAt), gt(teamMembershipTable.expiresAt, now))),
      and(eq(teamTable.personalOwnerId, teamMembershipTable.userId), isNull(teamMembershipTable.expiresAt),
        eq(teamMembershipTable.isSystemRole, 1), eq(teamMembershipTable.roleId, SYSTEM_ROLES_ENUM.OWNER)),
    ),
  );
}

