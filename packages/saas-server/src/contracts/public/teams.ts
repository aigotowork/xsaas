import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { teamListSchema, teamSchema, updateTeamSchema } from "@xsaas/saas-server/modules/api/schemas/teams.schema.ts";
import { createTeamSchema } from "@xsaas/saas-server/modules/identity/schemas/team.schema.ts";
import { teamIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
export const teamContract = {
  listTeams: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listTeams",
    tags: [API_TAGS.teams],
    summary: "List the caller's teams",
    description: "Lists every team the authenticated account is an active member of, with the account's " +
      "role and workspace kind (`personal` or `shared`) in each. Personal workspaces are visible " +
      "only to their permanent owner. Inactive or expired memberships are omitted. A team-scoped API " +
      "key lists only the single team it is scoped to.",
    scope: "teams:read",
    audience: "any",
    method: "GET",
    path: "/teams",
    successStatus: 200,
    successDescription: "The caller's teams.",
    input: z.object({}),
    output: teamListSchema,
  }),
  createTeam: publicOperation({
    serverAction: "teams",
    sessionAuth: "verified",
    operationId: "createTeam",
    tags: [API_TAGS.teams],
    summary: "Create a team",
    description: "Creates a shared workspace owned by the authenticated account, which also becomes its first member. " +
      "The slug is derived from the name. Fails with 403 in personal product mode or at the shared-team limit. " +
      "The account's automatically provisioned personal workspace does not consume that limit. " +
      "Account-level: a team-scoped API key is refused with 403.",
    scope: "teams:write",
    audience: "account",
    method: "POST",
    path: "/teams",
    successStatus: 201,
    successDescription: "The created team.",
    input: z.object({ body: createTeamSchema }),
    output: teamSchema,
  }),
  getTeam: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "getTeam",
    tags: [API_TAGS.teams],
    summary: "Get a team",
    description: "Returns one team the authenticated account belongs to. Teams the account is not an " +
      "active member of answer 404, never 403, so team ids cannot be probed. Includes the workspace " +
      "kind; a personal workspace is visible only to its permanent owner.",
    scope: "teams:read",
    audience: "team",
    method: "GET",
    path: "/teams/{teamId}",
    successStatus: 200,
    successDescription: "The team.",
    input: z.object({ params: teamIdParamSchema }),
    output: teamSchema,
  }),
  updateTeam: publicOperation({
    serverAction: "teams",
    sessionAuth: "verified",
    operationId: "updateTeam",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    tags: [API_TAGS.teams],
    summary: "Rename a team",
    description: "Changes a team's display name. Requires the `edit_team_settings` permission on that team. " +
      "The slug is deliberately left alone so existing links and invitations keep working.",
    scope: "teams:write",
    audience: "team",
    method: "PATCH",
    path: "/teams/{teamId}",
    successStatus: 200,
    successDescription: "The renamed team.",
    input: z.object({ params: teamIdParamSchema, body: updateTeamSchema }),
    output: teamSchema,
  })
};
