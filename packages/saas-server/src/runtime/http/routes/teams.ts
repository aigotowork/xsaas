import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { teamContract } from "@xsaas/saas-server/contracts/public/teams.ts";
import type { TeamOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
const teamImplementation = implement(teamContract).$context<TeamOperationContext & { operation: OperationContext }>().use(operationMiddleware);
export const teamRouter = teamImplementation.router({
  listTeams: teamImplementation.listTeams.handler(async ({ context }) => {
    return await context.teams.getUserTeams();
  }),
  createTeam: teamImplementation.createTeam.handler(async ({ input: request, context }) => {
    return await context.teams.createTeam({ ...request.body, analytics: await context.getTeamAnalyticsAttribution() });
  }),
  getTeam: teamImplementation.getTeam.handler(async ({ input: request, context }) => {
    return await context.teams.getTeamForCaller(request.params.teamId);
  }),
  updateTeam: teamImplementation.updateTeam.handler(async ({ input: request, context }) => {
    const { teamId } = request.params;
    const { name } = request.body;
    return await context.teams.renameTeam({ teamId, name });
  })
});
