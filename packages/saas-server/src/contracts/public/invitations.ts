import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { successSchema, teamIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { createInvitationSchema, invitationListSchema, teamRoleListSchema, DEFAULT_INVITATION_ROLE_ID } from "@xsaas/saas-server/modules/api/schemas/invitations.schema.ts";
import { revokeTeamInvitationSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";

export const invitationContract = {
  listTeamRoles: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listTeamRoles",
    tags: [API_TAGS.invitations],
    summary: "List the roles a team can assign",
    description: "Lists every role id accepted by createTeamInvitation, with the permissions each one " +
      "grants. System roles (`owner`, `member`, `guest`) exist on every team and are passed " +
      "with `isSystemRole: true`; roles the team defined itself are passed with " +
      "`isSystemRole: false`. `isAssignable` is false for roles an invitation cannot grant, " +
      "such as `owner`. Personal workspaces report only their permanent owner role and its " +
      "restricted permissions. No role is assignable in personal product mode. " +
      "Requires the `access_dashboard` permission.",
    scope: "members:read",
    audience: "team",
    method: "GET",
    path: "/teams/{teamId}/roles",
    successStatus: 200,
    successDescription: "The roles this team can assign.",
    input: z.object({ params: teamIdParamSchema }),
    output: teamRoleListSchema,
  }),
  listTeamInvitations: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listTeamInvitations",
    tags: [API_TAGS.invitations],
    summary: "List pending team invitations",
    description: "Lists invitations that have not been accepted and have not expired. Requires the " +
      "`invite_members` permission; callers without it receive an empty list, never invitee emails.",
    scope: "members:read",
    audience: "team",
    method: "GET",
    path: "/teams/{teamId}/invitations",
    successStatus: 200,
    successDescription: "The team's pending invitations.",
    input: z.object({ params: teamIdParamSchema }),
    output: invitationListSchema,
  }),
  createTeamInvitation: publicOperation({
    serverAction: "teams",
    sessionAuth: "verified",
    operationId: "createTeamInvitation",
    rateLimit: "TEAM_INVITE",
    rateLimitKey: "ip",
    tags: [API_TAGS.invitations],
    summary: "Invite someone to a team",
    description: "Sends an invitation email for a team seat. `roleId` is optional and defaults to " +
      `\`${DEFAULT_INVITATION_ROLE_ID}\`; call listTeamRoles for the other ids this team accepts, ` +
      "and pass `isSystemRole: false` alongside a role the team defined itself. Requires the " +
      "`invite_members` permission and a free seat on the team's plan — inviting past the seat " +
      "limit answers 403, and the response detail names the limit. The response never reveals " +
      "whether the address already has an account or is already a member. Personal workspaces " +
      "and personal product mode refuse invitations with 403.",
    scope: "invites:write",
    audience: "team",
    method: "POST",
    path: "/teams/{teamId}/invitations",
    successStatus: 201,
    successDescription: "The invitation was sent.",
    input: z.object({ params: teamIdParamSchema, body: createInvitationSchema }),
    output: successSchema,
  }),
  revokeTeamInvitation: publicOperation({
    serverAction: "teams",
    sessionAuth: "verified",
    operationId: "revokeTeamInvitation",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    tags: [API_TAGS.invitations],
    summary: "Revoke a pending invitation",
    description: "Deletes a pending invitation so its link stops working. Requires the `invite_members` " +
      "permission. An already accepted or unknown invitation answers 404.",
    scope: "invites:write",
    audience: "team",
    method: "DELETE",
    path: "/teams/{teamId}/invitations/{invitationId}",
    successStatus: 200,
    successDescription: "The invitation was revoked.",
    input: z.object({ params: revokeTeamInvitationSchema }),
    output: successSchema,
  })
};
