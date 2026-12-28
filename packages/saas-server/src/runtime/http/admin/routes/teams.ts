/** @aiPurpose Bind staff subscription operations to the supplied billing capability. */
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminTeamContract } from "@xsaas/saas-server/contracts/admin/teams.ts";
import type { TeamBillingAdministration } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";

const adminTeamImplementation = implement(adminTeamContract).$context<{ operation: OperationContext; teamBilling: TeamBillingAdministration; actorId: string }>().use(operationMiddleware);
export const adminTeamRouter = adminTeamImplementation.router({
  adminCancelTeamSubscription: adminTeamImplementation.adminCancelTeamSubscription.handler(async ({ input: request, context }) => {
    const { teamId } = request.params;
    const { reason } = request.body;
    return await context.teamBilling.cancelTeamSubscriptionAsAdmin({
      teamId,
      reason: `Cancelled by staff ${context.actorId}: ${reason}`,
    });
  })
});
