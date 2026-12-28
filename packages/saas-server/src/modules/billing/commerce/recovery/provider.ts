/** @aiPurpose Read bounded original Stripe Checkout identities with the pinned server SDK. */
import "server-only";
import type Stripe from "stripe";
import { stripeScope } from "../scope";
import type { ProviderScopeConfiguration, Purchase } from "../contracts";
import { readProviderPages, PROVIDER_PAGE_SIZE } from "../facts/provider";
import { providerId } from "../facts/normalize";
import { proveOriginalCheckout } from "./policy";
import type { CheckoutRecoveryProvider } from "./contracts";

export async function createStripeCheckoutRecoveryProvider({ stripe, config }: {
  stripe: Stripe; config: ProviderScopeConfiguration;
}): Promise<CheckoutRecoveryProvider> {
  return checkoutRecoveryStripeReads({ stripe, scope: await stripeScope({ stripe, config }) });
}

export function checkoutRecoveryStripeReads({ stripe, scope }: {
  stripe: Pick<Stripe, "checkout" | "invoices">; scope: CheckoutRecoveryProvider["scope"];
}): CheckoutRecoveryProvider {
  return {
    scope,
    retrieveSession: ({ sessionId }) => stripe.checkout.sessions.retrieve(sessionId),
    listSessions: ({ customerId, subscriptionId, paymentIntentId, cursor }) => stripe.checkout.sessions.list({
      limit: PROVIDER_PAGE_SIZE,
      ...(customerId ? { customer: customerId } : {}), ...(subscriptionId ? { subscription: subscriptionId } : {}),
      ...(paymentIntentId ? { payment_intent: paymentIntentId } : {}), ...(cursor ? { starting_after: cursor } : {})
    }),
    listLines: ({ sessionId, cursor }) => stripe.checkout.sessions.listLineItems(sessionId, {
      limit: PROVIDER_PAGE_SIZE,
      ...(cursor ? { starting_after: cursor } : {})
    }),
    retrieveInvoice: ({ invoiceId }) => stripe.invoices.retrieve(invoiceId),
    listInvoiceLines: ({ invoiceId, cursor }) => stripe.invoices.listLineItems(invoiceId, {
      limit: PROVIDER_PAGE_SIZE,
      ...(cursor ? { starting_after: cursor } : {})
    }),
  };
}

export async function readCheckoutSessionProof({ provider, purchase, returnUrl, session }: {
  provider: CheckoutRecoveryProvider; purchase: Purchase; returnUrl: string; session: Stripe.Checkout.Session;
}) {
  const lines = await readProviderPages({ fetchPage: (cursor) => provider.listLines({ sessionId: session.id, cursor }) });
  const invoiceId = session.mode === "subscription" ? providerId(session.invoice) : null;
  let invoice;
  if (invoiceId) {
    const value = await provider.retrieveInvoice({ invoiceId });
    const page = await readProviderPages({ fetchPage: (cursor) => provider.listInvoiceLines({ invoiceId, cursor }) });
    invoice = { value, lines: page.data, complete: page.complete };
  }
  return proveOriginalCheckout({ purchase, returnUrl, session, lines, invoice });
}
