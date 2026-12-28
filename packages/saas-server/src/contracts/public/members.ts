import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { successSchema, teamIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { teamMemberListSchema } from "@xsaas/saas-server/modules/api/schemas/members.schema.ts";
import { removeMemberSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";

export const memberContract = {
  listTeamMembers: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listTeamMembers",
    tags: [API_TAGS.members],
    summary: "List team members",
    description: "Lists every membership of a team with the member's identity, role, and join date. " +
      "Requires the `access_dashboard` permission on that team.",
    scope: "members:read",
    audience: "team",
    method: "GET",
    path: "/teams/{teamId}/members",
    successStatus: 200,
    successDescription: "The team's members.",
    input: z.object({ params: teamIdParamSchema }),
    output: teamMemberListSchema,
  }),
  removeTeamMember: publicOperation({
    serverAction: "teams",
    sessionAuth: "verified",
    operationId: "removeTeamMember",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    tags: [API_TAGS.members],
    summary: "Remove a team member",
    description: "Removes a member from a team. Requires the `remove_members` permission on that team; " +
      "the team owner can never be removed this way.",
    scope: "members:write",
    audience: "team",
    method: "DELETE",
    path: "/teams/{teamId}/members/{userId}",
    successStatus: 200,
    successDescription: "The member was removed.",
    input: z.object({ params: removeMemberSchema }),
    output: successSchema,
  })
};
