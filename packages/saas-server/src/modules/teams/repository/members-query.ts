/** @aiPurpose Build the bounded administrator membership read with distinct user-role aliases. */
import "server-only";

import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { QueryBuilder } from "drizzle-orm/sqlite-core";

import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { repositoryProjection } from "@xsaas/saas-server/runtime/storage/index.ts";

/** @aiPurpose Expose the original bounded team-member SQL and its column decoders. @aiUsage Call behind platform-admin authorization; execute query.toSQL() once and decode its same result with columns, preserving the original D1 metadata. */
export function createTeamMembersQuery({ database, teamId, limit }: {
  database: Pick<QueryBuilder, "select">;
  teamId: string;
  limit: number;
}) {
  const memberUser = alias(userTable, "member_user");
  const inviterUser = alias(userTable, "inviter_user");
  const columns = {
    teamId: teamTable.id, teamName: teamTable.name,
    membershipId: teamMembershipTable.id, membershipTeamId: teamMembershipTable.teamId,
    membershipUserId: teamMembershipTable.userId, membershipInvitedBy: teamMembershipTable.invitedBy,
    isActive: teamMembershipTable.isActive, roleId: teamMembershipTable.roleId,
    memberUserId: memberUser.id, memberEmail: memberUser.email,
    inviterUserId: inviterUser.id, inviterEmail: inviterUser.email,
  };
  const projection = repositoryProjection(columns);
  const query = database.select(projection).from(teamTable)
    .innerJoin(teamMembershipTable, eq(teamMembershipTable.teamId, teamTable.id))
    .innerJoin(memberUser, eq(memberUser.id, teamMembershipTable.userId))
    .leftJoin(inviterUser, eq(inviterUser.id, teamMembershipTable.invitedBy))
    .where(eq(teamTable.id, teamId)).orderBy(asc(teamMembershipTable.id)).limit(limit);
  return { query, columns };
}
