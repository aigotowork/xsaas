/** @aiPurpose Dispatch verified Stripe money independently of catalog bindings and retain legacy subscription reconciliation. */
import "server-only";

import type Stripe from "stripe";

import type { BillingSubscriptions, TeamSubscriptionEffects } from "./contracts";
import stripeEvents from "@xsaas/saas-server/modules/billing/policy/stripe-webhook-events.json";

// Events we act on. All of them resolve to a subscription that we re-fetch and snapshot,
// so replays and out-of-order delivery converge to the same team state (idempotent).
const HANDLED_EVENTS = new Set(stripeEvents.subscription);

// Minimal shape we depend on so tests can inject a fake Stripe client.
// oxlint-disable-next-line project/no-unused-module-exports -- exported for injection in tests.
export interface StripeSubscriptionFetcher {
  subscriptions: {
    retrieve: (id: string) => Promise<Stripe.Subscription>;
  };
}

function getEventSubscriptionId(event: Stripe.Event): string | null {
  const object = event.data.object;

  if (object.object === "subscription" && typeof object.id === "string") {
    return object.id;
  }

  if (object.object === "invoice") {
    // On the current API version the subscription lives under invoice.parent.
    const fromParent = object.parent?.subscription_details?.subscription;
    if (typeof fromParent === "string") {
      return fromParent;
    }
    if (fromParent && typeof fromParent === "object" && typeof fromParent.id === "string") {
      return fromParent.id;
    }

    // Fallback for older payload shapes, which the current SDK types no longer declare.
    const legacy = "subscription" in object ? object.subscription : undefined;
    if (typeof legacy === "string") {
      return legacy;
    }
    if (legacy && typeof legacy === "object" && "id" in legacy && typeof legacy.id === "string") {
      return legacy.id;
    }
  }

  return null;
}

interface HandleStripeEventOptions {
  event: Stripe.Event;
  effects: TeamSubscriptionEffects;
  handleCommerceStripeEvent(input: { event: Stripe.Event }): Promise<unknown>;
  // Overrides only the legacy subscription reader; monetary intake keeps its scoped Commerce dependencies.
  getProvider(): Promise<StripeSubscriptionFetcher>;
  subscriptions: Pick<BillingSubscriptions, "reconcileTeamFromSubscription">;
}

/** @aiPurpose Process verified monetary facts before projecting the legacy team subscription. @aiUsage Production webhook callers use this composite; monetary failures propagate for Stripe retry. */
export async function handleStripeEvent({
  event, getProvider, subscriptions, effects, handleCommerceStripeEvent,
}: HandleStripeEventOptions): Promise<StripeEventResult> {
  if (stripeEvents.commerce.includes(event.type)) {
    await handleCommerceStripeEvent({ event });
  }
  return handleLegacyTeamStripeEvent({ event, getProvider, subscriptions, effects });
}

/** @aiPurpose Refresh only the legacy team subscription mirror. @aiUsage Isolated projection consumers supply a subscription reader; this does not record monetary facts or admit native purchases. */
export async function handleLegacyTeamStripeEvent({ event, getProvider, subscriptions, effects }: {
  event: Stripe.Event; getProvider(): Promise<StripeSubscriptionFetcher>;
  subscriptions: Pick<BillingSubscriptions, "reconcileTeamFromSubscription">; effects: TeamSubscriptionEffects;
}): Promise<StripeEventResult> {
  if (!HANDLED_EVENTS.has(event.type)) {
    return STRIPE_EVENT_RESULT.IGNORED;
  }

  const subscriptionId = getEventSubscriptionId(event);
  if (!subscriptionId) {
    return STRIPE_EVENT_RESULT.NO_SUBSCRIPTION;
  }

  const client = await getProvider();

  // Re-fetch the subscription so we always write Stripe's latest state (source of truth).
  let subscription: Stripe.Subscription;
  try {
    subscription = await client.subscriptions.retrieve(subscriptionId);
  } catch (error) {
    console.error("Failed to retrieve subscription for webhook", { subscriptionId, error });
    throw error;
  }

  await subscriptions.reconcileTeamFromSubscription({ subscription, effects });

  return STRIPE_EVENT_RESULT.OK;
}

// Keep these low-cardinality: `src/api/webhooks/stripe.ts` puts them on a trace span.
export const STRIPE_EVENT_RESULT = {
  IGNORED: "ignored",
  NO_SUBSCRIPTION: "no_subscription",
  OK: "ok",
} as const;

type StripeEventResult = (typeof STRIPE_EVENT_RESULT)[keyof typeof STRIPE_EVENT_RESULT];
