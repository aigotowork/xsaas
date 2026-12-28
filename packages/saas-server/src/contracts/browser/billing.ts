/** @aiPurpose Declare private subscription commands without exposing additional HTTP operations. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { TeamSubscriptionCommands } from "@xsaas/saas-server/modules/teams/subscriptions/index.ts";
import { cancelSubscriptionSchema, changePlanSchema, completeTrialSchema, createSubscriptionSchema, paidSubscriptionCheckoutSchema, teamBillingSchema, updateAddonQuantitySchema } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";

export const billingBrowserContract = {
  createSubscription: browserOperation({ operationId: "createSubscription", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: paidSubscriptionCheckoutSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["createSubscription"]>>>() }),
  startTrialSetup: browserOperation({ operationId: "startTrialSetup", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: createSubscriptionSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["startTrialSetup"]>>>() }),
  completeTrial: browserOperation({ operationId: "completeTrial", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: completeTrialSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["completeTrial"]>>>() }),
  changePlan: browserOperation({ operationId: "changePlan", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: changePlanSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["changePlan"]>>>() }),
  updateAddonQuantity: browserOperation({ operationId: "updateAddonQuantity", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: updateAddonQuantitySchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["updateAddonQuantity"]>>>() }),
  cancelSubscription: browserOperation({ operationId: "cancelSubscription", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: cancelSubscriptionSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["cancelSubscription"]>>>() }),
  resumePayment: browserOperation({ operationId: "resumePayment", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: teamBillingSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["resumePayment"]>>>() }),
  createBillingPortalSession: browserOperation({ operationId: "createBillingPortalSession", serverAction: "billing", auth: "verified", rateLimit: "BILLING", rateLimitKey: "ip", input: teamBillingSchema, output: type<Awaited<ReturnType<TeamSubscriptionCommands["createBillingPortalSession"]>>>() }),
};
