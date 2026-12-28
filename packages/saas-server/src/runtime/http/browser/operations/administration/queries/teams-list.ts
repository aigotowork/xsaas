/** @aiPurpose Bind teams-list browser operations while preserving native domain and browser effects. */
import "server-only";
import type { AdminTeamReader } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ getTeams: administrationContract.getTeams }).$context<{ operation: OperationContext; teamReads: AdminTeamReader; }>().use(operationMiddleware);

/** @aiPurpose Share the teams-list implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationTeamsListRouter = implementation.router({
  getTeams: implementation.getTeams.handler(async ({ input, context }) => {
    return context.teamReads.listAdminTeams(input)
  }),
});
