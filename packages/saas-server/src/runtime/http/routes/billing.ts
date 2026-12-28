import "server-only";
import { implement } from "@orpc/server";
import { billingContract } from "@xsaas/saas-server/contracts/public/billing.ts";
import type { BillingTeamReader } from "@xsaas/saas-server/modules/billing/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
const billingImplementation = implement(billingContract).$context<{ operation: OperationContext; billingTeams: BillingTeamReader }>().use(operationMiddleware);
export const billingRouter = billingImplementation.router({
  getTeamBilling: billingImplementation.getTeamBilling.handler(async ({ input: request, context }) => {
    return await context.billingTeams.getSummary({ teamId: request.params.teamId });
  })
});
