/** @aiPurpose Require the Checkout's actual original invoice before deriving a subscription anniversary. */
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { providerId } from "./facts/normalize";

export function requireOriginalInvoiceId(session: Pick<Stripe.Checkout.Session, "invoice">): string {
  const id = providerId(session.invoice);
  if (!id) {
    throw new ActionError("billing_provider_object_mismatch", "original_invoice_missing");
  }
  return id;
}

export function assertInvoiceLineage({ session, invoice, original }: InvoiceLineageInput): void {
  const customerId = providerId(session.customer);
  const subscriptionId = providerId(session.subscription);
  if (original.id !== requireOriginalInvoiceId(session) || session.mode !== "subscription" || !customerId || !subscriptionId
    || providerId(invoice.customer) !== customerId || providerId(original.customer) !== customerId
    || providerId(invoice.parent?.subscription_details?.subscription) !== subscriptionId
    || providerId(original.parent?.subscription_details?.subscription) !== subscriptionId
    || invoice.livemode !== session.livemode || original.livemode !== session.livemode) {
    throw new ActionError("billing_provider_object_mismatch", "original_invoice_links_mismatch");
  }
}

interface InvoiceLineageInput {
  session: Pick<Stripe.Checkout.Session, "invoice" | "customer" | "subscription" | "mode" | "livemode">;
  invoice: Pick<Stripe.Invoice, "id" | "customer" | "parent" | "livemode">;
  original: Pick<Stripe.Invoice, "id" | "customer" | "parent" | "livemode">;
}
