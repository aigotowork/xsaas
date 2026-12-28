/** @aiPurpose Assemble trusted trial completion/recovery with a per-invocation provider and D1 session. */
import "server-only";
import { createApplicationBillingSubscriptions } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { createTrialReservationRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createBillingInvocation, requireApplicationBilling } from "../billing/application";
import type { BillingInvocation } from "../billing/contracts";
import { createApplicationSchedulerService } from "@xsaas/saas-server/composition/scheduler/index.ts";
import { createStripeTrialBilling, createTeamTrialService, type TeamTrialService } from "@xsaas/saas-server/modules/teams/trials/index.ts";

/** @aiPurpose Select real trial adapters only at a billing action or lazy maintenance boundary. @aiUsage Do not construct on a Worker startup path or billing-disabled path. */
export async function createApplicationTeamTrialService(input: Partial<BillingInvocation> = {}): Promise<TeamTrialService> {
  const invocation = createBillingInvocation(input);
  const stripe = await requireApplicationBilling().getProvider();
  const now = () => new Date(invocation.now);
  return createTeamTrialService({
    repo: createTrialReservationRepo({ db: invocation.db, now }),
    billing: createStripeTrialBilling({ stripe, subscriptions: createApplicationBillingSubscriptions(invocation), effects: {
      enqueueTeamSessionsRefresh: (teamId) => createApplicationSchedulerService().enqueueTeamSessionsRefresh(teamId),
    } }),
    now,
  });
}
