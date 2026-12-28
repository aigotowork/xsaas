/** @aiPurpose Bind teams browser operations while preserving native domain and browser effects. */
import "server-only";
import type { TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import type { UserCredentialAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ setTeamName: administrationContract.setTeamName, removeTeamMember: administrationContract.removeTeamMember }).$context<{ operation: OperationContext; teams: TeamAdministration; userCredentials: UserCredentialAdministration; }>().use(operationMiddleware);

/** @aiPurpose Share the teams implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationTeamsRouter = implementation.router({
  setTeamName: implementation.setTeamName.handler(async ({ input, context }) => {
    const renamed = await context.teams.applyTeamRename({ ...input, actingUserId: null });

    // Narrowed on purpose: the full row carries Stripe ids, and an action's result is serialized
    // to the browser.
    return { id: renamed.id, name: renamed.name, slug: renamed.slug };
  }),
  removeTeamMember: implementation.removeTeamMember.handler(async ({ input, context }) => {
    const result = await context.userCredentials.removeUserFromTeam(input);

    return result;
  }),
});
