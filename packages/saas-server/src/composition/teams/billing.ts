/** @aiPurpose Compose trusted staff subscription billing with the request database and lazy Stripe provider. */
import "server-only";
import type Stripe from "stripe";
import { REVENUE_PRESERVING_CANCEL_PARAMS } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createTeamBillingRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createTeamBillingAdministration, type TeamBillingAdministration } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import { createApplicationSchedulerService } from "../scheduler/index";
import { createApplicationBillingSubscriptions } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { requireApplicationBilling } from "../billing/application";

const STRIPE_MISSING_RESOURCE_CODE = "resource_missing";

/** @aiPurpose Supply staff risk and cancellation capabilities. @aiUsage Call after the staff guard; provider initialization remains lazy and retries preserve their recorded subscription ID. */
export function createApplicationTeamBillingAdministration(): TeamBillingAdministration {
  const selection = requireApplicationBilling();
  const db = getDB();
  const subscriptions = createApplicationBillingSubscriptions({ db });
  const effects = { enqueueTeamSessionsRefresh: (teamId: string) => createApplicationSchedulerService().enqueueTeamSessionsRefresh(teamId) };
  return createTeamBillingAdministration<Stripe.Subscription>({
    repo: createTeamBillingRepo({ db }),
    provider: {
      async listOpenInvoices({ customerId, limit }) {
        const invoices = await (await selection.getProvider()).invoices.list({ customer: customerId, status: "open", limit });
        return invoices.data.map((invoice) => ({ amountDue: invoice.amount_due ?? 0, currency: invoice.currency }));
      },
      async cancelSubscription({ subscriptionId, reason }) {
        try {
          return await (await selection.getProvider()).subscriptions.cancel(subscriptionId, {
            ...REVENUE_PRESERVING_CANCEL_PARAMS,
            cancellation_details: { comment: reason },
          });
        } catch (error) {
          if (typeof error === "object" && error !== null && "code" in error && error.code === STRIPE_MISSING_RESOURCE_CODE) {
            return null;
          }
          throw error;
        }
      },
    },
    reconcileSubscription: (input) => subscriptions.reconcileTeamFromSubscription({ ...input, effects }),
    settleRecordedSubscription: (input) => subscriptions.settleRecordedSubscription({ ...input, effects }),
  });
}
