/** @aiPurpose Adapt the existing billing lifecycle and exact Stripe receipts to the native trial port. */
import "server-only";
import type Stripe from "stripe";
import type { TrialBilling } from "../contracts";
import { getPlan } from "@xsaas/app/config/constants/plans.ts";
import { getPlanPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import { getStripeSubscriptionTransitionPolicy } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import type { BillingSubscriptions, TeamSubscriptionEffects } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";
import { isDefiniteStripeFailure, isPaymentMethodRejection } from "./failure-classification";

interface StripeTrialClient {
  subscriptions: {
    create(params: Stripe.SubscriptionCreateParams, options: Stripe.RequestOptions): Promise<Stripe.Subscription>;
    retrieve(id: string): Promise<Stripe.Subscription>;
    cancel(id: string): Promise<Stripe.Subscription>;
  };
  setupIntents: { retrieve(id: string): Promise<Stripe.SetupIntent> };
}

/** @aiPurpose Keep all provider actions and existing billing reconciliation behind one adapter. @aiUsage Acquire Stripe at application composition; this constructor performs no I/O. */
export function createStripeTrialBilling({ stripe, effects, subscriptions }: {
  stripe: StripeTrialClient;
  effects: TeamSubscriptionEffects;
  subscriptions: Pick<BillingSubscriptions, "claimTeamSubscription" | "ensureStripeCustomer" | "markUserTrialUsed" | "reconcileTeamFromSubscription" | "settleRecordedSubscription">;
}): TrialBilling<Stripe.Subscription> {
  const { claimTeamSubscription, ensureStripeCustomer, markUserTrialUsed, reconcileTeamFromSubscription, settleRecordedSubscription } = subscriptions;
  return {
    async retrieveSetupIntent(id) {
      const intent = await stripe.setupIntents.retrieve(id);
      return { customerId: typeof intent.customer === "string" ? intent.customer : intent.customer?.id ?? null,
        paymentMethodId: typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method?.id ?? null,
        status: intent.status, metadata: intent.metadata ?? {} };
    },
    createSubscription: (input) => stripe.subscriptions.create({ customer: input.customerId, items: [{ price: input.priceId }],
      trial_period_days: input.trialDays, trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
      default_payment_method: input.paymentMethodId, payment_settings: { save_default_payment_method: "on_subscription" },
      metadata: { teamId: input.teamId } }, { idempotencyKey: `team-trial:${input.id}` }),
    retrieveSubscription: (id) => stripe.subscriptions.retrieve(id),
    cancelSubscription: (id) => stripe.subscriptions.cancel(id),
    ensureCustomer: ensureStripeCustomer,
    settleRecordedSubscription: (input) => settleRecordedSubscription({ ...input, effects }),
    claimTeamSubscription,
    reconcileSubscription: (input) => reconcileTeamFromSubscription({ ...input, effects }),
    markUserTrialUsed,
    getPlanTerms({ planId, interval }) {
      const trialDays = getPlan(planId).trialDays ?? 0;
      return { trialDays, priceId: trialDays > 0 ? getPlanPriceId({ planId, interval }) : "" };
    },
    hasEnded: (subscription) => getStripeSubscriptionTransitionPolicy(subscription.status)?.subscription === "clear",
    consumedTrial: (subscription) => subscription.status === "trialing" || Boolean(getStripeSubscriptionTransitionPolicy(subscription.status)?.grantsPaidAccess),
    isDefiniteFailure: isDefiniteStripeFailure,
    isPaymentMethodRejection,
    isMissing: (error) => typeof error === "object" && error !== null && "code" in error && error.code === "resource_missing",
  };
}
