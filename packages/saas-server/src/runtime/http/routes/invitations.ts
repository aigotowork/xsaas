import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { invitationContract } from "@xsaas/saas-server/contracts/public/invitations.ts";
import { toIsoString } from "@xsaas/saas-server/runtime/utils/formatting/iso-timestamp.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { TeamOperationContext, TeamService } from "@xsaas/saas-server/modules/teams/index.ts";
import { type invitationSchema } from "@xsaas/saas-server/modules/api/schemas/invitations.schema.ts";
type PendingInvitation = Awaited<ReturnType<TeamService["getTeamMemberManagementData"]>>["pendingInvitations"][number];
function toInvitationDto(invitation: PendingInvitation): z.output<typeof invitationSchema> {
  return {
    id: invitation.id,
    email: invitation.email,
    roleId: invitation.roleId,
    roleName: invitation.roleName,
    isSystemRole: invitation.isSystemRole,
    createdAt: toIsoString(invitation.createdAt),
    expiresAt: toIsoString(invitation.expiresAt),
  };
}
const invitationImplementation = implement(invitationContract).$context<TeamOperationContext & { operation: OperationContext }>().use(operationMiddleware);
export const invitationRouter = invitationImplementation.router({
  listTeamRoles: invitationImplementation.listTeamRoles.handler(async ({ input: request, context }) => await context.teams.listTeamRoles(request.params.teamId)),
  listTeamInvitations: invitationImplementation.listTeamInvitations.handler(async ({ input: request, context }) => {
    const { pendingInvitations } = await context.teams.getTeamMemberManagementData(request.params.teamId);
    return pendingInvitations.map(toInvitationDto);
  }),
  createTeamInvitation: invitationImplementation.createTeamInvitation.handler(async ({ input: request, context }) => {
    const { teamId } = request.params;
    const input = request.body;
    const result = await context.teams.inviteUserToTeam({ teamId, ...input, analytics: await context.getTeamAnalyticsAttribution() });
    return result;
  }),
  revokeTeamInvitation: invitationImplementation.revokeTeamInvitation.handler(async ({ input: request, context }) => {
    const { teamId, invitationId } = request.params;
    return await context.teams.revokeTeamInvitation({ teamId, invitationId });
  })
});
