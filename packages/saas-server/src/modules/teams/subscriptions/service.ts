/** @aiPurpose Implement the sole team subscription command flow with explicit per-invocation dependencies. */
import "server-only";
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getPlan } from "@xsaas/app/config/constants/plans.ts";
import { getAddon, getAddonMaxQuantity } from "@xsaas/app/config/constants/addons.ts";
import { getStripeSubscriptionTransitionPolicy, REVENUE_PRESERVING_CANCEL_PARAMS } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { TEAMS_DASHBOARD_PATH } from "@xsaas/app/config/constants.ts";
import { resolvePlanItem } from "@xsaas/saas-server/modules/billing/subscriptions/items.ts";
import { legacyCheckoutIdentity, type CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { getWorkspaceKind, isWorkspaceAddonAvailable } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { createSubscriptionSchema, paidSubscriptionCheckoutSchema, changePlanSchema, completeTrialSchema, cancelSubscriptionSchema, teamBillingSchema, updateAddonQuantitySchema, TrialSetupMetadata } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";
import type { TeamSubscriptionCommands, SubscriptionCheckoutResult, SubscriptionPortalInput,
  TeamSubscriptionDependencies, TeamSubscriptionProvider } from "./contracts";

/** @aiPurpose Bind all subscription I/O without selecting a default runtime. @aiUsage Supply request/task collaborators; construction performs no provider, identity or storage calls. */
export function createTeamSubscriptionCommands<Provider extends TeamSubscriptionProvider>({ access, repo, getProvider, createDiscounts, legacyCheckout, billing, trials, availability, prices, classifyItems, getPortalConfigurationId }: TeamSubscriptionDependencies<Provider>): TeamSubscriptionCommands {
  return { createSubscription, startTrialSetup, completeTrial, changePlan, updateAddonQuantity, cancelSubscription, resumePayment, createBillingPortalSession };

  // Reads the invoice's confirmation_secret client secret from an expanded subscription.
  function readClientSecret(subscription: Stripe.Subscription): string | null {
    const invoice = subscription.latest_invoice;
    if (!invoice || typeof invoice === "string") {
      return null;
    }
    return invoice.confirmation_secret?.client_secret ?? null;
  }

  // requireTeamPermission already proved membership, so a missing row is a deleted team.
  async function requireTeam(teamId: string) {
    const team = await repo.getTeam(teamId);

    if (!team) {
      throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Billing.errorStartCheckout" });
    }

    return team;
  }

  async function assertBillingEnabled() {
    if (!availability.isBillingEnabled()) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.billingDisabledNotice" });
    }
  }

  async function assertBillingCheckoutEnabled() {
    await assertBillingEnabled();
    if (!(await availability.isCheckoutEnabled())) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.checkoutDisabledNotice" });
    }
  }

  // Shared preamble for actions that operate on an EXISTING subscription (change/cancel/
  // resume): asserts billing is enabled, requires the ACCESS_BILLING permission, and loads
  // the team's active subscription id (throwing if there is none).
  async function requireExistingSubscription(teamId: string) {
    await assertBillingEnabled();
    await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_BILLING });

    const stripe = await getProvider();
    const team = await repo.getTeam(teamId);

    if (!team?.stripeSubscriptionId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorStartCheckout" });
    }

    return { stripe, subscriptionId: team.stripeSubscriptionId, team };
  }

  // The loser of a concurrent subscribe race discards its just-created incomplete
  // subscription and returns the winner's checkout state, so double-clicking clients
  // converge on a single payment flow.
  async function convergeOnWinningCheckout({
    teamId,
    losingSubscriptionId,
  }: {
    teamId: string;
    losingSubscriptionId: string;
  }) {
    const stripe = await getProvider();

    const current = await repo.getTeam(teamId);
    if (current?.stripeSubscriptionId === losingSubscriptionId) {
      return subscriptionCheckoutResult(await stripe.subscriptions.retrieve(losingSubscriptionId, { expand: ["latest_invoice.confirmation_secret"] }));
    }
    await stripe.subscriptions.cancel(losingSubscriptionId).catch((error: unknown) => {
      // Unpaid incomplete subscriptions auto-expire on Stripe's side, so a failed
      // cleanup is safe to leave behind.
      console.error("createSubscriptionAction: losing-subscription cleanup failed", error);
    });

    const winner = await repo.getTeam(teamId);
    const winnerSubscription = winner?.stripeSubscriptionId
      ? await stripe.subscriptions.retrieve(winner.stripeSubscriptionId, {
        expand: ["latest_invoice.confirmation_secret"],
      }).catch((error: unknown) => {
        console.error("createSubscriptionAction: winning subscription retrieve failed", error);
        return null;
      })
      : null;
    if (!winnerSubscription) {
      throw new ActionError("CONFLICT", { key: "Client.Dashboard.Billing.errorStartCheckout" });
    }

    return subscriptionCheckoutResult(winnerSubscription);
  }

  async function createSubscription(parsedInput: z.output<typeof paidSubscriptionCheckoutSchema>): ReturnType<TeamSubscriptionCommands["createSubscription"]> {
    await assertBillingEnabled();
    const { teamId, planId, interval, requestKey, discount } = parsedInput;
    const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_BILLING });
    const stripe = await getProvider();
    const team = await requireTeam(teamId);
    const input = { teamId, planId, interval, requestKey, discount, actorId: session.user.id };
    const discounts = createDiscounts();
    const existing = await discounts.getAdmission(legacyCheckoutIdentity(input));
    if (!existing) {
      await assertBillingCheckoutEnabled();
    }
    try {
      if (existing?.providerObjectId) {
        const resumed = await resumeAdmittedCheckout({ stripe, admission: existing, team });
        if (!resumed.claimed) {
          return convergeOnWinningCheckout({ teamId, losingSubscriptionId: resumed.subscription.id });
        }
        return subscriptionCheckoutResult(resumed.subscription);
      }
      if (!existing && team.stripeSubscriptionId) {
        await billing.settleRecordedSubscription({ teamId, recordedSubscriptionId: team.stripeSubscriptionId });
      }
      const admission = existing ?? await legacyCheckout.admit({ input, stripe, priceId: prices.getPlanPriceId({ planId, interval }),
        customerId: await billing.ensureCustomer({ teamId, actingUserEmail: session.user.email }),
      });
      const subscription = await legacyCheckout.createSubscription({ stripe, admission });
      await discounts.linkProvider({ admissionId: admission.admissionId, providerObjectId: subscription.id });
      const claimedSlot = team.stripeSubscriptionId === subscription.id || await billing.claimSubscription({ teamId, subscriptionId: subscription.id });
      if (!claimedSlot) {
        return convergeOnWinningCheckout({ teamId, losingSubscriptionId: subscription.id });
      }
      await billing.reconcileSubscription({ subscription });
      return subscriptionCheckoutResult(subscription);
    } catch (error) {
      if (error instanceof ActionError) {
        if (error.code.startsWith("billing_")) {
          throw new ActionError(error.code, { key: "Client.Dashboard.Billing.errorStartCheckout" });
        }
        throw error;
      }
      console.error("createSubscriptionAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  async function resumeAdmittedCheckout({ stripe, admission, team }: {
    stripe: Provider; admission: CheckoutDiscountAdmission;
    team: Awaited<ReturnType<typeof requireTeam>>;
  }): Promise<{ subscription: Stripe.Subscription; claimed: boolean }> {
    await legacyCheckout.verifyScope({ stripe, admission });
    const subscription = await stripe.subscriptions.retrieve(admission.providerObjectId!, { expand: ["latest_invoice.confirmation_secret"] });
    if (getStripeSubscriptionTransitionPolicy(subscription.status)?.subscription === "retain") {
      const claimedSlot = team.stripeSubscriptionId === subscription.id || await billing.claimSubscription({ teamId: team.id, subscriptionId: subscription.id });
      if (!claimedSlot) {
        return { subscription, claimed: false };
      }
      await billing.reconcileSubscription({ subscription });
    }
    return { subscription, claimed: true };
  }

  function subscriptionCheckoutResult(subscription: Stripe.Subscription): SubscriptionCheckoutResult {
    const clientSecret = readClientSecret(subscription);
    const invoice = typeof subscription.latest_invoice === "object" ? subscription.latest_invoice : null;
    const paymentComplete = subscription.status === "active" && invoice?.status === "paid" && invoice.amount_remaining === 0;
    if (!clientSecret && !paymentComplete) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorNoClientSecret" });
    }
    return { success: true, clientSecret, subscriptionId: subscription.id, paymentComplete,
      initialAmountMinor: invoice?.amount_due, currency: invoice?.currency };
  }

  // Resolves the trial the acting user may start on this plan: 0 when the plan offers
  // no trial or the team/user has already used theirs.
  async function resolveTrialDays({
    teamId,
    planId,
    userId,
  }: {
    teamId: string;
    planId: string;
    userId: string;
  }): Promise<number> {
    const trialDays = getPlan(planId).trialDays ?? 0;
    if (trialDays <= 0) {
      return 0;
    }
    return (await billing.isTrialEligible({ teamId, userId })) ? trialDays : 0;
  }

  // Card-first trial flow, step 1: hand the client a SetupIntent so the Payment Element
  // can verify a payment method. No subscription exists at this point — abandoning the
  // dialog grants no trial and no access.
  async function startTrialSetup({ teamId, planId, interval }: z.output<typeof createSubscriptionSchema>): ReturnType<TeamSubscriptionCommands["startTrialSetup"]> {
    await assertBillingCheckoutEnabled();

    const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_BILLING });
    const stripe = await getProvider();

    const trialDays = await resolveTrialDays({ teamId, planId, userId: session.user.id });
    if (trialDays <= 0) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }

    const team = await requireTeam(teamId);

    try {
      if (team.stripeSubscriptionId) {
        await billing.settleRecordedSubscription({ teamId, recordedSubscriptionId: team.stripeSubscriptionId });
      }

      const customerId = await billing.ensureCustomer({
        teamId,
        actingUserEmail: session.user.email,
      });

      const setupIntent = await stripe.setupIntents.create({
        customer: customerId,
        usage: "off_session",
        // completeTrialSubscription reads the plan and interval back from here.
        metadata: { teamId, planId, interval } satisfies TrialSetupMetadata,
      });

      if (!setupIntent.client_secret) {
        throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorNoClientSecret" });
      }

      return { success: true, clientSecret: setupIntent.client_secret };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("startTrialSetupAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  // Card-first trial flow, step 2: verify the confirmed SetupIntent server-side, then
  // create the trialing subscription with the verified card as its default payment
  // method. Every trial therefore starts with a chargeable card already attached, and
  // Stripe charges it automatically the moment the trial ends.
  async function completeTrial({ teamId, setupIntentId }: z.output<typeof completeTrialSchema>): ReturnType<TeamSubscriptionCommands["completeTrial"]> {
    await assertBillingEnabled();

    const session = await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_BILLING });

    // The service reads the plan from the SetupIntent and checks eligibility when it acquires
    // the persisted attempt. A check here would reject the retained reservation needed to
    // resume an ambiguous Stripe request with its stable idempotency key.
    try {
      await trials.completeTrialSubscription({
        teamId,
        userId: session.user.id,
        actingUserEmail: session.user.email,
        setupIntentId,
      });

      return { success: true };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("completeTrialAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  async function changePlan({ teamId, planId, interval }: z.output<typeof changePlanSchema>): ReturnType<TeamSubscriptionCommands["changePlan"]> {
    const { stripe, subscriptionId } = await requireExistingSubscription(teamId);

    try {
      const current = await stripe.subscriptions.retrieve(subscriptionId);

      // A past_due/incomplete/unpaid subscription must settle its open payment first;
      // otherwise the price swap piles prorations onto a team that is still locked out.
      if (!getStripeSubscriptionTransitionPolicy(current.status)?.grantsPaidAccess) {
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorPlanChangeRequiresPaidAccess" });
      }

      // Swap only the PLAN item; add-on items ride along untouched — except on a
      // month<->year switch, where every item must move to its matching-interval
      // price (Stripe rejects mixed intervals on one subscription).
      const classified = classifyItems(current);
      const planItem = resolvePlanItem(classified);

      const items: Stripe.SubscriptionUpdateParams.Item[] = [
        { id: planItem?.id, price: prices.getPlanPriceId({ planId, interval }) },
      ];
      for (const { item, addonId } of classified.addonItems) {
        if (item.price?.recurring?.interval !== interval) {
          items.push({
            id: item.id,
            price: prices.getAddonPriceId({ addonId, interval }),
            quantity: item.quantity ?? 1,
          });
        }
      }

      const updated = await stripe.subscriptions.update(subscriptionId, {
        items,
        proration_behavior: "create_prorations",
      });

      // Optimistically reconcile so the UI updates without waiting for the webhook.
      await billing.reconcileSubscription({ subscription: updated });

      return { success: true };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("changePlanAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  // Sets the ABSOLUTE quantity of one add-on on the team's subscription: adds the item on
  // first purchase, updates its quantity, or deletes it at 0. Prorations land on the next
  // invoice, so no payment confirmation step is needed here.
  async function updateAddonQuantity({ teamId, addonId, quantity }: z.output<typeof updateAddonQuantitySchema>): ReturnType<TeamSubscriptionCommands["updateAddonQuantity"]> {
    const { stripe, subscriptionId, team } = await requireExistingSubscription(teamId);

    const addon = getAddon(addonId);
    if (!addon) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorAddonUnavailable" });
    }
    if (quantity > 0 && !isWorkspaceAddonAvailable({ kind: getWorkspaceKind(team), limits: addon.limits })) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorAddonUnavailable" });
    }
    if (quantity > getAddonMaxQuantity(addon)) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorAddonMaxQuantity", params: { max: getAddonMaxQuantity(addon) } });
    }

    try {
      const current = await stripe.subscriptions.retrieve(subscriptionId);

      // Add-ons ride on a subscription that grants paid access; a past_due/unpaid/
      // paused subscription must settle its plan payment first.
      if (!getStripeSubscriptionTransitionPolicy(current.status)?.grantsPaidAccess) {
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.addonsRequirePaidPlan" });
      }

      const classified = classifyItems(current);
      // Defensive: operate on the first matching item and drop any duplicates (Stripe
      // rejects same-price duplicates, but items added in the dashboard are untrusted).
      const [primary, ...duplicates] = classified.addonItems.filter((entry) => entry.addonId === addonId);

      if (!primary && quantity === 0) {
        return { success: true };
      }

      const items: Stripe.SubscriptionUpdateParams.Item[] = primary
        ? [quantity === 0 ? { id: primary.item.id, deleted: true } : { id: primary.item.id, quantity }]
        : [{
          // New item: match the subscription's billing interval (all items share one).
          price: prices.getAddonPriceId({
            addonId,
            interval: resolvePlanItem(classified)?.price?.recurring?.interval === "year" ? "year" : "month",
          }),
          quantity,
        }];
      items.push(...duplicates.map(({ item }) => ({ id: item.id, deleted: true })));

      const updated = await stripe.subscriptions.update(subscriptionId, {
        items,
        proration_behavior: "create_prorations",
      });

      // Optimistically reconcile so the UI updates without waiting for the webhook.
      await billing.reconcileSubscription({ subscription: updated });

      return { success: true };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("updateAddonQuantityAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  async function cancelSubscription({ teamId, atPeriodEnd }: z.output<typeof cancelSubscriptionSchema>): ReturnType<TeamSubscriptionCommands["cancelSubscription"]> {
    const { stripe, subscriptionId } = await requireExistingSubscription(teamId);

    try {
      // The page can show a stale status after a lost webhook. Stripe refuses an update on an
      // ended subscription, so only sync the row. Cancel now only when no paid access remains.
      const current = await stripe.subscriptions.retrieve(subscriptionId);
      const policy = getStripeSubscriptionTransitionPolicy(current.status);
      if (policy?.subscription === "clear") {
        await billing.reconcileSubscription({ subscription: current });
        return { success: true, canceledNow: true };
      }
      const canceledNow = !atPeriodEnd && !policy?.grantsPaidAccess;

      // Immediate cancellation states both flags. With both left at their `false` defaults
      // Stripe deletes pending prorations — the add-on units a team bought mid-period and then
      // cancelled before the cycle closed were never invoiced. The `atPeriodEnd` branch is
      // unaffected: pending prorations stay in place and bill when the period closes.
      const updated = canceledNow
        ? await stripe.subscriptions.cancel(subscriptionId, REVENUE_PRESERVING_CANCEL_PARAMS)
        : await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });

      // Optimistically reconcile so the UI updates without waiting for the webhook.
      await billing.reconcileSubscription({ subscription: updated });

      return { success: true, canceledNow };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("cancelSubscriptionAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }

  // Fetches the open invoice's confirmation_secret so the client can re-confirm a
  // past_due / incomplete payment (SCA) via the Payment Element.
  async function resumePayment({ teamId }: z.output<typeof teamBillingSchema>): ReturnType<TeamSubscriptionCommands["resumePayment"]> {
    const { stripe, subscriptionId } = await requireExistingSubscription(teamId);

    const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
      expand: ["latest_invoice.confirmation_secret"],
    });

    // The team row can be stale after a lost webhook. A paid invoice still returns a
    // secret, but the Payment Element cannot load it, so stop before the dialog opens.
    await billing.reconcileSubscription({ subscription });
    if (!getStripeSubscriptionTransitionPolicy(subscription.status)?.needsPaymentAction) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorNoOpenPayment" });
    }

    const clientSecret = readClientSecret(subscription);

    if (!clientSecret) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorNoClientSecret" });
    }

    return { success: true, clientSecret };
  }

  // Opens a Stripe Customer Portal session for payment method updates, invoice history,
  // and billing details. Plan changes and cancellation stay in-app (see actions above);
  // keep them disabled in the portal configuration so there is a single code path.
  async function createBillingPortalSession({ teamId, getReturnContext }: SubscriptionPortalInput): ReturnType<TeamSubscriptionCommands["createBillingPortalSession"]> {
    await assertBillingEnabled();
    await access.requireTeamPermission({ teamId, permission: TEAM_PERMISSIONS.ACCESS_BILLING });

    const team = await repo.getTeam(teamId);

    // The portal has nothing to show until the team has a Stripe customer (created on
    // first checkout); the UI hides the button until then.
    if (!team?.stripeCustomerId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorBillingPortal" });
    }

    try {
      const { locale, baseUrl } = await getReturnContext();
      // Provisioned by `pnpm stripe:setup`: enables billing-details editing (business
      // name, address, VAT/tax IDs), invoices, and payment method updates. When unset,
      // Stripe falls back to the account's default portal configuration.
      const portalConfigurationId = getPortalConfigurationId();

      const portalSession = await (await getProvider()).billingPortal.sessions.create({
        customer: team.stripeCustomerId,
        ...(portalConfigurationId ? { configuration: portalConfigurationId } : {}),
        // The request host, so a preview deployment returns to itself. The locale prefix stays,
        // because a bare path would let the proxy pick the locale from the cookie instead.
        return_url: absoluteLocalizedUrl({
          pathname: getWorkspaceKind(team) === "personal" ? "/dashboard/billing" : `${TEAMS_DASHBOARD_PATH}/${team.slug}/billing`,
          locale,
          baseUrl,
        }),
        locale,
      });

      return { success: true, url: portalSession.url };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      console.error("createBillingPortalSessionAction failed", error);
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Dashboard.Billing.errorPaymentProvider" });
    }
  }
}
