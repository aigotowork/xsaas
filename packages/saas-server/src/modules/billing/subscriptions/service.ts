import type { SubscriptionTeam, SubscriptionProjection } from "../model/index";
import type { BillingSubscriptionRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import type { BillingSubscriptions, TeamSubscriptionView, TeamSubscriptionEffects } from "./contracts";
import "server-only";

import type Stripe from "stripe";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { addonQuantitiesFromItems, classifySubscriptionItems, resolvePlanItem, type ClassifiedSubscriptionItems } from "@xsaas/saas-server/modules/billing/subscriptions/items.ts";
import { DEFAULT_PLAN_ID, getPlan, type BillingInterval, type TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import { fromStoredAddonQuantities, toStoredAddonQuantities } from "@xsaas/app/config/constants/addons.ts";
import { getStripeSubscriptionTransitionPolicy, REVENUE_PRESERVING_CANCEL_PARAMS } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";

export function createBillingSubscriptions({ repo, getProvider, now = () => new Date() }: { repo: BillingSubscriptionRepo; getProvider(): Promise<Stripe>; now?: () => Date }): BillingSubscriptions {

// The item whose period/interval describes the subscription: the plan item when one
// resolves, otherwise the first item (all items share an interval on one subscription,
// so an add-on-only fallback still reads correctly).
function getAnchorItem({ subscription, classified }: {
  subscription: Stripe.Subscription; classified: ClassifiedSubscriptionItems;
}): Stripe.SubscriptionItem | null {
  return resolvePlanItem(classified) ?? subscription.items?.data?.[0] ?? null;
}

// On the current Stripe API version the billing period lives on subscription ITEMS,
// not on the subscription object (`sub.current_period_end` was removed in basil+).
function getSubscriptionPeriodEnd(anchorItem: Stripe.SubscriptionItem | null): Date | null {
  const periodEnd = anchorItem?.current_period_end;
  return periodEnd ? new Date(periodEnd * 1000) : null;
}

// Narrows Stripe's recurring interval (day/week/month/year) to the two the app sells.
function getSubscriptionInterval(anchorItem: Stripe.SubscriptionItem | null): BillingInterval | null {
  // Stripe types recurring.interval as an open enum (`… | OtherString`), which blocks
  // literal narrowing; comparing as a plain string restores it.
  const interval: string | undefined = anchorItem?.price?.recurring?.interval;
  return interval === "month" || interval === "year" ? interval : null;
}

function getCustomerId(customer: Stripe.Subscription["customer"]): string | null {
  if (!customer) {
    return null;
  }
  return typeof customer === "string" ? customer : customer.id;
}

interface EnsureStripeCustomerParams {
  teamId: string;
  actingUserEmail?: string | null;
}

interface TeamSubscriptionSlotParams {
  teamId: string;
  subscriptionId: string;
}

// Atomically claims the team's single subscription slot for a just-created subscription.
// Concurrent subscribes each create an incomplete subscription; exactly one claim wins.
// A false return means another attempt holds the slot — the caller must cancel its
// subscription and converge on the winner's.
async function claimTeamSubscription({
  teamId,
  subscriptionId,
}: TeamSubscriptionSlotParams): Promise<boolean> {

  return repo.claimSubscription({ teamId, subscriptionId });
}

// Releases the slot when Stripe no longer knows the recorded subscription (e.g. deleted
// in the dashboard). Conditional so a concurrently claimed replacement is never cleared.
// File-local: the only caller is settleRecordedSubscription below.
async function releaseTeamSubscription({
  teamId,
  subscriptionId,
}: TeamSubscriptionSlotParams): Promise<void> {

  await repo.releaseSubscription({ teamId, subscriptionId });
}

// Settles whatever subscription the team currently records so a new checkout can claim
// the slot: blocks while one is genuinely active, cancels cancelable ones, and releases
// ids Stripe has confirmed no longer exist. Shared by the subscribe/trial actions and the
// trial-recovery service.
async function settleRecordedSubscription({
  teamId,
  recordedSubscriptionId,
  effects,
}: {
  teamId: string;
  recordedSubscriptionId: string;
  effects: TeamSubscriptionEffects;
}): Promise<void> {
  const stripe = await getProvider();

  const existing = await stripe.subscriptions
    .retrieve(recordedSubscriptionId)
    .catch((error: unknown) => {
      // Only a Stripe-confirmed missing subscription may release the slot; any other
      // failure (network, auth) must not risk creating a duplicate subscription.
      if ((error as { code?: string })?.code === "resource_missing") {
        return null;
      }
      throw error;
    });

  if (!existing) {
    await releaseTeamSubscription({ teamId, subscriptionId: recordedSubscriptionId });
    return;
  }

  const policy = getStripeSubscriptionTransitionPolicy(existing.status);

  if (!policy || policy.subscribe === "block") {
    // Save the live status before the refusal: after a lost webhook the team row can still
    // say past_due for a subscription that is now active, and the page reads only the row.
    if (policy) {
      await reconcileTeamFromSubscription({ subscription: existing, effects });
    }
    throw new ActionError("CONFLICT", { key: "Client.Dashboard.Billing.errorStartCheckout" });
  }

  // Do not create a replacement unless Stripe confirms the old subscription is
  // canceled. Reconciling the terminal snapshot releases the team's slot.
  //
  // `invoiceOnCancel` is the per-status decision, held beside the other lifecycle rules rather
  // than as a condition here: an `incomplete` subscription collected nothing, while `unpaid` and
  // `paused` ones ran and can carry prorations or usage we are owed.
  const settled = policy.subscribe === "cancel"
    ? await stripe.subscriptions.cancel(existing.id, {
        ...REVENUE_PRESERVING_CANCEL_PARAMS,
        invoice_now: policy.invoiceOnCancel,
      })
    : existing;
  await reconcileTeamFromSubscription({ subscription: settled, effects });
}

// Idempotent: reuses the team's existing Stripe customer, otherwise creates one and
// atomically claims the team field. Falls back to the acting user's email since
// `billingEmail` has no write path yet.
async function ensureStripeCustomer({
  teamId,
  actingUserEmail,
}: EnsureStripeCustomerParams): Promise<string> {
  const team = await repo.findTeam({ teamId });

  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }

  if (team.stripeCustomerId) {
    return team.stripeCustomerId;
  }

  const customer = await (await getProvider()).customers.create({
    email: team.billingEmail ?? actingUserEmail ?? undefined,
    name: team.name,
    metadata: { teamId },
  });

  const claimedCustomerId = await repo.claimCustomer({ teamId, customerId: customer.id });
  if (claimedCustomerId) {
    return claimedCustomerId;
  }

  const canonicalTeam = await repo.findTeam({ teamId });

  if (!canonicalTeam?.stripeCustomerId) {
    throw new Error(`Could not persist Stripe customer for team: ${teamId}`);
  }

  return canonicalTeam.stripeCustomerId;
}

// Keeps the Stripe customer's display name in step with the team name; a team without a
// customer yet is a no-op. Callers run it as a post-commit follow-up, so every failure —
// including a missing-key config error — has to surface as a rejection they can catch.
async function syncStripeCustomerName({
  stripeCustomerId,
  name,
}: {
  stripeCustomerId: string | null;
  name: string;
}): Promise<void> {
  if (!stripeCustomerId) {
    return;
  }

  await (await getProvider()).customers.update(stripeCustomerId, { name });
}

// One free trial per team AND per user: the team stamp stops re-trialing the same team,
// the user stamp stops farming trials by creating fresh teams. Stripe dashboard-granted
// trials bypass this on purpose (support can always comp a customer).
//
// Also consults `team_trial_reservation` so the UI pre-check and the atomic gate
// (acquireTrialAttempt) share one truth: an in-flight reservation for either the user
// or the team means the trial is already spent, even before the `trialUsedAt` stamps land.
// The reservation table is intentionally NOT in the relational schema, so it is queried
// with the core builder; a single indexed `.limit(1)` keeps this cheap for RSC render.
async function isTrialEligible({
  teamId,
  userId,
}: {
  teamId: string;
  userId: string;
}): Promise<boolean> {
  const facts = await repo.trialFacts({ teamId, userId });
  return facts.teamExists && !facts.teamUsedAt && !facts.userUsedAt && !facts.reserved;
}

// Stamps the acting user when they start a trial. Conditional so the first trial's
// date is never overwritten.
async function markUserTrialUsed(userId: string): Promise<void> {

  await repo.markUserTrialUsed({ userId, now: now() });
}

interface ReconcileParams {
  // A fresh subscription snapshot fetched from Stripe (source of truth).
  subscription: Stripe.Subscription;
  effects: TeamSubscriptionEffects;
}

// Writes the Stripe subscription snapshot onto the team row. Because the caller passes
// a freshly-fetched subscription, replays and out-of-order webhooks converge to the same
// state (idempotent). Returns the affected teamId (or null if no team matched).
async function reconcileTeamFromSubscription({
  subscription,
  effects,
}: ReconcileParams): Promise<string | null> {

  const team = await resolveSubscriptionTeam(subscription);

  if (!team) {
    return null;
  }

  const policy = getStripeSubscriptionTransitionPolicy(subscription.status);
  if (!policy) {
    throw new Error(`Unsupported Stripe subscription status: ${subscription.status}`);
  }

  // Snapshots for a subscription other than the team's current one — a replaced
  // predecessor's late webhook, or the loser of a concurrent checkout race — must
  // never clobber the current reference. Ignore them entirely.
  if (team.stripeSubscriptionId && team.stripeSubscriptionId !== subscription.id) {
    return team.id;
  }

  const cancelAtPeriodEnd = subscription.cancel_at_period_end ? 1 : 0;

  if (policy.plan === "free") {
    await repo.saveProjection({ teamId: team.id, subscriptionId: subscription.id, projection: {
        subscriptionPlanId: DEFAULT_PLAN_ID,
        stripeSubscriptionId: policy.subscription === "clear" ? null : subscription.id,
        subscriptionStatus: policy.statusWrite === "clear" ? null : subscription.status,
        subscriptionInterval: null,
        subscriptionAddonIds: null,
        cancelAtPeriodEnd,
        planExpiresAt: null,
      } });
  } else {
    await repo.saveProjection({ teamId: team.id, subscriptionId: subscription.id,
      projection: retainedSubscriptionProjection({ subscription, team, cancelAtPeriodEnd }) });
  }

  await effects.enqueueTeamSessionsRefresh(team.id);

  return team.id;
}

function retainedSubscriptionProjection({ subscription, team, cancelAtPeriodEnd }: {
  subscription: Stripe.Subscription; team: SubscriptionTeam; cancelAtPeriodEnd: number;
}): SubscriptionProjection {
  const classified = classifySubscriptionItems(subscription);
  const anchorItem = getAnchorItem({ subscription, classified });
  const planId = classified.planId ?? team.subscriptionPlanId ?? DEFAULT_PLAN_ID;

  // Unknown items mean this deployment can't fully interpret the subscription
  // (rotated price envs, or items added in the Stripe dashboard). Keep going with the
  // fallbacks above, but say so — silence here would mislabel billing state quietly.
  if (classified.unknownItems.length) {
    console.warn("reconcileTeamFromSubscription: unrecognized subscription item prices", {
      subscriptionId: subscription.id,
      priceIds: classified.unknownItems.map((item) => item.price?.id ?? null),
    });
  }

  return {
    stripeSubscriptionId: subscription.id,
    subscriptionPlanId: planId,
    subscriptionStatus: subscription.status,
    subscriptionInterval: getSubscriptionInterval(anchorItem),
    subscriptionAddonIds: toStoredAddonQuantities(addonQuantitiesFromItems(classified)),
    cancelAtPeriodEnd,
    planExpiresAt: getSubscriptionPeriodEnd(anchorItem),
    // A team gets one free trial ever; stamp the first time Stripe reports `trialing`
    // (covers both app-created trials and ones granted in the Stripe dashboard).
    ...(subscription.status === "trialing" && !team.trialUsedAt
      ? { trialUsedAt: now() }
      : {}),
  };
}

async function resolveSubscriptionTeam(subscription: Stripe.Subscription): Promise<SubscriptionTeam | undefined> {
  const subscriptionCustomerId = getCustomerId(subscription.customer);
  const metadataTeamId = subscription.metadata?.teamId;
  let team = metadataTeamId
    ? await repo.findTeam({ teamId: metadataTeamId })
    : undefined;

  // Trust the customer of record over metadata: if the metadata-resolved team is bound
  // to a DIFFERENT Stripe customer, the teamId metadata is stale or forged — never write
  // this subscription onto it. Fall through to resolving by the subscription's actual
  // customer instead.
  if (team && team.stripeCustomerId && subscriptionCustomerId && team.stripeCustomerId !== subscriptionCustomerId) {
    console.warn("reconcileTeamFromSubscription: subscription customer does not match metadata team", {
      subscriptionId: subscription.id,
      metadataTeamId,
      teamCustomerId: team.stripeCustomerId,
      subscriptionCustomerId,
    });
    team = undefined;
  }

  if (!team && subscriptionCustomerId) {
    team = await repo.findTeam({ customerId: subscriptionCustomerId });
  }

  return team;
}

// Read helper for the billing UI. Reads only the local snapshot: Stripe is the source
// of truth, but webhooks + action-side reconciles keep the team row current, so reads
// (including the post-checkout activation poll) never need a live Stripe call.
async function getTeamSubscription(teamId: string): Promise<TeamSubscriptionView> {
  const team = await repo.findTeam({ teamId });

  const plan = getPlan(team?.subscriptionPlanId);

  return {
    planId: plan.id as TeamPlanId,
    plan,
    status: team?.subscriptionStatus ?? null,
    interval: team?.subscriptionInterval ?? null,
    addons: fromStoredAddonQuantities(team?.subscriptionAddonIds),
    planExpiresAt: team?.planExpiresAt ?? null,
    stripeSubscriptionId: team?.stripeSubscriptionId ?? null,
    cancelAtPeriodEnd: Boolean(team?.cancelAtPeriodEnd),
    needsPaymentAction: getStripeSubscriptionTransitionPolicy(team?.subscriptionStatus)?.needsPaymentAction ?? false,
  };
}

  return { claimTeamSubscription, settleRecordedSubscription, ensureStripeCustomer, syncStripeCustomerName, isTrialEligible, markUserTrialUsed, reconcileTeamFromSubscription, getTeamSubscription };
}

export type { TeamSubscriptionEffects } from "./contracts";
