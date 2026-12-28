/** @aiPurpose Publish the original team-members query for automatic inspection discovery. */
import "server-only";
import { teamMembersInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/teams.ts";
import { DATABASE_SCENARIO_DEFAULT_ROWS } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import { defineStoredDatabaseQuery } from "@xsaas/saas-server/runtime/storage/index.ts";
import { createTeamMembersQuery } from "./members-query";

export const databaseQueries = [defineStoredDatabaseQuery({
  input: teamMembersInput, preview: { teamId: "__scope__" }, limit: (parameters) => parameters.limit ?? DATABASE_SCENARIO_DEFAULT_ROWS,
  build: ({ database, parameters, fetchLimit }) => createTeamMembersQuery({ database, teamId: parameters.teamId, limit: fetchLimit }),
  mapRow: (row) => ({ ...row, isActive: Boolean(row.isActive) }),
  roles: { team: { id: "team", role: "team" }, team_membership: { id: "membership", role: "membership", joinId: "team-memberships" },
    member_user: { id: "member-user", role: "member", joinId: "membership-user" }, inviter_user: { id: "inviter-user", role: "inviter", joinId: "membership-inviter" } },
})];
