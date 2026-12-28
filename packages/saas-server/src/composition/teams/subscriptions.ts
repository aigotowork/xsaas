/** @aiPurpose Compose team subscription commands with live access and the established billing, trial and discount implementations. */
import "server-only";
import type Stripe from "stripe";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createTeamSubscriptionCommands, type TeamSubscriptionCommands } from "@xsaas/saas-server/modules/teams/subscriptions/index.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { getAddonPriceId, getPlanPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import { classifySubscriptionItems } from "@xsaas/saas-server/modules/billing/subscriptions/items.ts";
import { createApplicationBillingSubscriptions, type TeamSubscriptionEffects } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { createBillingInvocation, requireApplicationBilling } from "../billing/application";
import { createApplicationCheckoutDiscountService, createApplicationLegacyCheckoutService } from "../promotion/index";
import { createApplicationSchedulerService } from "../scheduler/index";
import { createApplicationTeamTrialService } from "./trials";

/** @aiPurpose Select required subscription collaborators for the current invocation. @aiUsage Construct after operation admission; Stripe and trial recovery remain lazy until the authorized command needs them. */
export function createApplicationTeamSubscriptionCommands(): TeamSubscriptionCommands {
  const selection = requireApplicationBilling();
  const invocation = createBillingInvocation();
  const { db } = invocation;
  const subscriptions = createApplicationBillingSubscriptions(invocation);
  const legacyCheckout = createApplicationLegacyCheckoutService(invocation);
  const effects: TeamSubscriptionEffects = {
    enqueueTeamSessionsRefresh: (teamId) => createApplicationSchedulerService().enqueueTeamSessionsRefresh(teamId),
  };
  return createTeamSubscriptionCommands<Stripe>({
    access: { requireTeamPermission: ({ teamId, permission }) => requireTeamPermission(teamId, permission) },
    repo: createTeamRepo({ db }),
    getProvider: selection.getProvider,
    createDiscounts: () => createApplicationCheckoutDiscountService({ db, now: () => invocation.now }),
    legacyCheckout: {
      admit: legacyCheckout.admit,
      createSubscription: legacyCheckout.createSubscription,
      verifyScope: legacyCheckout.verifyScope,
    },
    billing: {
      ensureCustomer: subscriptions.ensureStripeCustomer,
      claimSubscription: subscriptions.claimTeamSubscription,
      isTrialEligible: subscriptions.isTrialEligible,
      reconcileSubscription: (input) => subscriptions.reconcileTeamFromSubscription({ ...input, effects }),
      settleRecordedSubscription: (input) => subscriptions.settleRecordedSubscription({ ...input, effects }),
    },
    trials: { completeTrialSubscription: async (input) => (await createApplicationTeamTrialService(invocation)).completeTrialSubscription(input) },
    availability: { isBillingEnabled: selection.isEnabled, isCheckoutEnabled: selection.isCheckoutEnabled },
    prices: { getAddonPriceId, getPlanPriceId },
    classifyItems: classifySubscriptionItems,
    getPortalConfigurationId: selection.getPortalConfigurationId,
  });
}
