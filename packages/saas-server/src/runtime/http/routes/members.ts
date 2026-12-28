import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { memberContract } from "@xsaas/saas-server/contracts/public/members.ts";
import { toNullableIsoString } from "@xsaas/saas-server/runtime/utils/formatting/iso-timestamp.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { TeamOperationContext, TeamService } from "@xsaas/saas-server/modules/teams/index.ts";
import { type teamMemberSchema } from "@xsaas/saas-server/modules/api/schemas/members.schema.ts";
type TeamMemberRecord = Awaited<ReturnType<TeamService["getTeamMemberManagementData"]>>["members"][number];
// Typed against the documented schema, so renaming a field here without renaming it there (or
// vice versa) is a compile error rather than a wrong public document with green CI.
function toTeamMemberDto(member: TeamMemberRecord): z.output<typeof teamMemberSchema> {
  return {
    membershipId: member.id,
    userId: member.userId,
    email: member.user.email,
    firstName: member.user.firstName ?? null,
    lastName: member.user.lastName ?? null,
    avatar: member.user.avatar ?? null,
    roleId: member.roleId,
    roleName: member.roleName,
    isSystemRole: member.isSystemRole,
    isActive: member.isActive,
    joinedAt: toNullableIsoString(member.joinedAt),
  };
}
const memberImplementation = implement(memberContract).$context<TeamOperationContext & { operation: OperationContext }>().use(operationMiddleware);
export const memberRouter = memberImplementation.router({
  listTeamMembers: memberImplementation.listTeamMembers.handler(async ({ input: request, context }) => {
    const { members } = await context.teams.getTeamMemberManagementData(request.params.teamId);
    return members.map(toTeamMemberDto);
  }),
  removeTeamMember: memberImplementation.removeTeamMember.handler(async ({ input: request, context }) => {
    const { teamId, userId } = request.params;
    return await context.teams.removeTeamMember({ teamId, userId });
  })
});
