/** @aiPurpose Authenticate raw Stripe deliveries and dispatch verified events with retryable failure tracing. */
import "server-only";

import type Stripe from "stripe";
import { requireApplicationBilling } from "@xsaas/saas-server/composition/billing/application.ts";
import { type handleStripeEvent, STRIPE_EVENT_RESULT } from "@xsaas/saas-server/modules/billing/subscriptions/webhook.ts";
import { recordSpanException, withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { handleAuthStripeWebhook } from "@xsaas/saas-server/modules/identity/auth/stripe/webhook.ts";

// Never put the payload, customer ids, or amounts on the span. The event type is a fixed catalog.
const WEBHOOK_SPAN_NAME = "app.stripe.webhook";
const EVENT_TYPE_ATTRIBUTE = "app.stripe.event_type";
const OUTCOME_ATTRIBUTE = "app.stripe.outcome";

// Stripe webhook endpoint. Unauthenticated (Stripe calls it directly) — do NOT wrap in
// auth/CSRF/rate-limit middleware. Signature verification is the auth boundary.
/** @aiPurpose Authenticate a Stripe delivery. @aiUsage Supply the native application dispatcher; only verified original events reach it. */
export async function POST({ request, dispatch, createAuth }: StripeWebhookInput): Promise<Response> {
  // The span covers the whole body, so a refused signature is visible next to handler failures.
  const response = await withSpan({
    name: WEBHOOK_SPAN_NAME,
    run: (span) => handleWebhook({ request, dispatch, createAuth, span }),
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

async function handleWebhook({ request, dispatch, createAuth, span }: StripeWebhookInput & { span: Span }): Promise<Response> {
  // Only a template with NO Stripe config may no-op. A partial config (keys set but
  // webhook secret missing) must fall through to the 400 below so Stripe reports
  // failed deliveries instead of silently dropping lifecycle events.
  const config = getServerConfig().billing;
  if (!config.hasConfiguration) {
    span.setAttribute(OUTCOME_ATTRIBUTE, WEBHOOK_OUTCOME.NOT_CONFIGURED);
    return new Response(null, { status: 200 });
  }

  const secret = config.webhookSecret;
  const signature = request.headers.get("stripe-signature");

  if (!secret || !signature) {
    span.setAttribute(OUTCOME_ATTRIBUTE, WEBHOOK_OUTCOME.BAD_REQUEST);
    return new Response("Bad request", { status: 400 });
  }

  try {
    const response = await handleAuthStripeWebhook({
      request, createAuth, stripeClient: await requireApplicationBilling().getProvider(), stripeWebhookSecret: secret,
      onEvent: async (event) => {
        span.setAttribute(EVENT_TYPE_ATTRIBUTE, event.type);
        span.setAttribute(OUTCOME_ATTRIBUTE, await dispatch({ event }));
      },
    });
    if (response.status === 400) {
      span.setAttribute(OUTCOME_ATTRIBUTE, WEBHOOK_OUTCOME.BAD_SIGNATURE);
      return new Response("Webhook signature verification failed", { status: 400 });
    }
    if (!response.ok) {
      throw new Error("Native Stripe webhook unavailable");
    }
  } catch (error) {
    console.error("Stripe webhook handler failed", error);
    recordSpanException({ span, error });
    span.setAttribute(OUTCOME_ATTRIBUTE, WEBHOOK_OUTCOME.HANDLER_ERROR);
    // 500 tells Stripe to retry; our handlers are idempotent so retries are safe.
    return new Response("Webhook handler error", { status: 500 });
  }

  return new Response(null, { status: 200 });
}

// Every value of `app.stripe.outcome`: the handler's own results, plus the answers this route gives.
const WEBHOOK_OUTCOME = {
  ...STRIPE_EVENT_RESULT,
  BAD_REQUEST: "bad_request",
  BAD_SIGNATURE: "bad_signature",
  HANDLER_ERROR: "handler_error",
  NOT_CONFIGURED: "not_configured",
} as const;

interface StripeWebhookInput {
  request: Request;
  dispatch(input: { event: Stripe.Event }): ReturnType<typeof handleStripeEvent>;
  createAuth: Parameters<typeof handleAuthStripeWebhook>[0]["createAuth"];
}
