/** @aiPurpose Assemble signature-verified monetary intake with explicit provider authority and analytics. */
import "server-only";
import type Stripe from "stripe";
import { handleCommerceStripeEvent, stripeScope } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { createApplicationBillingRuntime } from "./index";
import { createApplicationBillingSubscriptions } from "./subscriptions";
import { createBillingInvocation, requireApplicationBilling } from "./application";
import { handleStripeEvent } from "@xsaas/saas-server/modules/billing/subscriptions/webhook.ts";
import { createApplicationSchedulerService } from "../scheduler/index";

/** @aiPurpose Bind native Commerce intake and required post-write team effects. @aiUsage Pass only signature-verified Stripe events from the HTTP adapter. */
export function handleApplicationStripeEvent({ event }: { event: Stripe.Event }): ReturnType<typeof handleStripeEvent> {
  const selection = requireApplicationBilling();
  const invocation = createBillingInvocation();
  return handleStripeEvent({
    event, getProvider: selection.getProvider, subscriptions: createApplicationBillingSubscriptions(invocation),
    effects: {
      enqueueTeamSessionsRefresh: (teamId) => createApplicationSchedulerService().enqueueTeamSessionsRefresh(teamId),
    },
    handleCommerceStripeEvent: async ({ event: commerceEvent }) => {
      const stripe = await selection.getProvider();
      const scope = await stripeScope({ stripe, config: selection.getProviderConfiguration() });
      await handleCommerceStripeEvent({ event: commerceEvent, stripe, scope,
        runtime: { ...createApplicationBillingRuntime(invocation), projection: selection.createCommerceProjection() } });
    },
  });
}
