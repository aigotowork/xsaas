/** @aiPurpose Declare the existing team subscription commands independently of transport and runtime acquisition. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { cancelSubscriptionSchema, changePlanSchema, completeTrialSchema, createSubscriptionSchema, paidSubscriptionCheckoutSchema, teamBillingSchema, updateAddonQuantitySchema } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";
import type Stripe from "stripe";
import type { CheckoutDiscountAdmission, CheckoutDiscountService, LegacyCheckoutRequest } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import type { getAddonPriceId, getPlanPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import type { classifySubscriptionItems } from "@xsaas/saas-server/modules/billing/subscriptions/items.ts";
import type { TeamAccess } from "../index";
import type { TeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import type { TeamTrialService } from "../trials/index";

export interface SubscriptionCommandResult { success: true }
export interface SubscriptionCheckoutResult extends SubscriptionCommandResult {
  clientSecret: string | null;
  subscriptionId: string;
  paymentComplete: boolean;
  initialAmountMinor: number | undefined;
  currency: string | undefined;
}
export interface SubscriptionPaymentResult extends SubscriptionCommandResult { clientSecret: string }
export interface SubscriptionCancellationResult extends SubscriptionCommandResult { canceledNow: boolean }
export interface SubscriptionPortalInput {
  teamId: string;
  getReturnContext(): Promise<{ locale: Locale; baseUrl: string }>;
}

/** @aiPurpose Preserve subscription admission, trial recovery and paid-access commands behind required collaborators. @aiUsage Construct per invocation; each method checks current billing availability and live team permission before protected I/O. */
export interface TeamSubscriptionCommands {
  createSubscription(input: z.output<typeof paidSubscriptionCheckoutSchema>): Promise<SubscriptionCheckoutResult>;
  startTrialSetup(input: z.output<typeof createSubscriptionSchema>): Promise<SubscriptionPaymentResult>;
  completeTrial(input: z.output<typeof completeTrialSchema>): Promise<SubscriptionCommandResult>;
  changePlan(input: z.output<typeof changePlanSchema>): Promise<SubscriptionCommandResult>;
  updateAddonQuantity(input: z.output<typeof updateAddonQuantitySchema>): Promise<SubscriptionCommandResult>;
  cancelSubscription(input: z.output<typeof cancelSubscriptionSchema>): Promise<SubscriptionCancellationResult>;
  resumePayment(input: z.output<typeof teamBillingSchema>): Promise<SubscriptionPaymentResult>;
  createBillingPortalSession(input: SubscriptionPortalInput): Promise<SubscriptionCommandResult & { url: string }>;
}

export interface TeamSubscriptionProvider {
  subscriptions: {
    retrieve(id: string, params?: Stripe.SubscriptionRetrieveParams): Promise<Stripe.Subscription>;
    update(id: string, params: Stripe.SubscriptionUpdateParams): Promise<Stripe.Subscription>;
    cancel(id: string, params?: Stripe.SubscriptionCancelParams): Promise<Stripe.Subscription>;
  };
  setupIntents: { create(params: Stripe.SetupIntentCreateParams): Promise<Pick<Stripe.SetupIntent, "client_secret">> };
  billingPortal: { sessions: { create(params: Stripe.BillingPortal.SessionCreateParams): Promise<{ url: string }> } };
}
export interface TeamSubscriptionBilling {
  ensureCustomer(input: { teamId: string; actingUserEmail: string | null }): Promise<string>;
  claimSubscription(input: { teamId: string; subscriptionId: string }): Promise<boolean>;
  reconcileSubscription(input: { subscription: Stripe.Subscription }): Promise<string | null>;
  settleRecordedSubscription(input: { teamId: string; recordedSubscriptionId: string }): Promise<void>;
  isTrialEligible(input: { teamId: string; userId: string }): Promise<boolean>;
}
export interface TeamSubscriptionCheckout<Provider extends TeamSubscriptionProvider> {
  admit(input: { input: LegacyCheckoutRequest; stripe: Provider; priceId: string; customerId: string }): Promise<CheckoutDiscountAdmission>;
  createSubscription(input: { stripe: Provider; admission: CheckoutDiscountAdmission }): Promise<Stripe.Subscription>;
  verifyScope(input: { stripe: Provider; admission: CheckoutDiscountAdmission }): Promise<void>;
}
export interface TeamSubscriptionDependencies<Provider extends TeamSubscriptionProvider> {
  access: Pick<TeamAccess, "requireTeamPermission">;
  repo: Pick<TeamRepo, "getTeam">;
  getProvider(): Promise<Provider>;
  createDiscounts(): Pick<CheckoutDiscountService, "getAdmission" | "linkProvider">;
  legacyCheckout: TeamSubscriptionCheckout<Provider>;
  billing: TeamSubscriptionBilling;
  trials: Pick<TeamTrialService, "completeTrialSubscription">;
  availability: { isBillingEnabled(): boolean; isCheckoutEnabled(): boolean | Promise<boolean> };
  prices: { getPlanPriceId: typeof getPlanPriceId; getAddonPriceId: typeof getAddonPriceId };
  classifyItems: typeof classifySubscriptionItems;
  getPortalConfigurationId(): string | undefined;
}
