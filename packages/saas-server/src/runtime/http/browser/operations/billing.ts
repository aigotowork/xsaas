/** @aiPurpose Bind private subscription operations and supply browser-owned portal return context. */
import "server-only";
import { implement } from "@orpc/server";
import { billingBrowserContract } from "@xsaas/saas-server/contracts/browser/billing.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { TeamSubscriptionCommands } from "@xsaas/saas-server/modules/teams/subscriptions/index.ts";
import { getRequestSiteUrl } from "@xsaas/saas-server/runtime/utils/http/request-site-url.ts";

const implementation = implement(billingBrowserContract).$context<{ operation: OperationContext; teamSubscriptions: TeamSubscriptionCommands }>().use(operationMiddleware);

export const billingBrowserRouter = implementation.router({
  createSubscription: implementation.createSubscription.handler(({ input, context }) => context.teamSubscriptions.createSubscription(input)),
  startTrialSetup: implementation.startTrialSetup.handler(({ input, context }) => context.teamSubscriptions.startTrialSetup(input)),
  completeTrial: implementation.completeTrial.handler(({ input, context }) => context.teamSubscriptions.completeTrial(input)),
  changePlan: implementation.changePlan.handler(({ input, context }) => context.teamSubscriptions.changePlan(input)),
  updateAddonQuantity: implementation.updateAddonQuantity.handler(({ input, context }) => context.teamSubscriptions.updateAddonQuantity(input)),
  cancelSubscription: implementation.cancelSubscription.handler(({ input, context }) => context.teamSubscriptions.cancelSubscription(input)),
  resumePayment: implementation.resumePayment.handler(({ input, context }) => context.teamSubscriptions.resumePayment(input)),
  createBillingPortalSession: implementation.createBillingPortalSession.handler(({ input, context }) => context.teamSubscriptions.createBillingPortalSession({
    ...input,
    getReturnContext: async () => {
      const [locale, baseUrl] = await Promise.all([context.operation.getLocale(), getRequestSiteUrl()]);
      return { locale, baseUrl };
    },
  })),
});
