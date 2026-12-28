/** @aiPurpose Connect the native Better Auth Stripe webhook without transferring workspace billing ownership. */
import "server-only";

import { stripe, type StripeOptions } from "@better-auth/stripe";
import type { Auth } from "better-auth";

/**
 * @aiPurpose Register the official signed event ingress with the application's billing dispatcher.
 * @aiUsage Inject this plugin only into the webhook request's explicitly composed auth server.
 */
export function createStripeWebhookPlugin(dependencies: StripeWebhookDependencies) {
  const plugin = stripe({
    ...dependencies,
    createCustomerOnSignUp: false,
    subscription: { enabled: false },
  });

  // Even webhook-only options declare a user Customer field and install customer-sync hooks.
  // Project the native endpoint so workspace Customers remain exclusively application-owned.
  return { id: plugin.id, version: plugin.version, endpoints: plugin.endpoints };
}

/**
 * @aiPurpose Preserve native signature verification while propagating billing failures for retry.
 * @aiUsage Supply a per-request auth factory and the canonical verified-event dispatcher.
 */
export async function handleAuthStripeWebhook({ request, createAuth, onEvent, ...dependencies }: StripeWebhookRequest): Promise<Response> {
  let dispatchFailed = false;
  let dispatchError: unknown;
  const plugin = createStripeWebhookPlugin({ ...dependencies, onEvent: async (event) => {
    try {
      await onEvent(event);
    } catch (error) {
      dispatchFailed = true;
      dispatchError = error;
      throw error;
    }
  } });
  const url = new URL(request.url);
  url.pathname = `/api/auth${plugin.endpoints.stripeWebhook.path}`;
  url.search = "";
  const response = await createAuth({ stripeWebhookPlugin: plugin }).handler(new Request(url, request));
  // @better-auth/stripe turns onEvent failures into 400; application intake failures need 500/retry.
  if (dispatchFailed) {
    throw dispatchError;
  }
  return response;
}

export type StripeWebhookPlugin = ReturnType<typeof createStripeWebhookPlugin>;

interface StripeWebhookDependencies {
  stripeClient: StripeOptions["stripeClient"];
  stripeWebhookSecret: StripeOptions["stripeWebhookSecret"];
  onEvent: NonNullable<StripeOptions["onEvent"]>;
}

interface StripeWebhookRequest extends StripeWebhookDependencies {
  request: Request;
  createAuth(input: { stripeWebhookPlugin: StripeWebhookPlugin }): Pick<Auth, "handler">;
}
