/** @aiPurpose Project verified Stripe source objects through injected analytics capabilities. */
import "server-only";

import type Stripe from "stripe";
import type { PaymentFact, Purchase } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { AnalyticsTransaction } from "../../contracts";
import { selectConfirmedInvoiceAmount, selectNativeCommerceLines, selectRefundInvoiceAllocation } from "./provider-facts";
import { selectAnalyticsTransaction, selectCommercePurchase, selectCommerceRefunds, selectSubscriptionStatusChange } from "./selectors";
import type { AnalyticsContexts } from "../../server/contracts";
import type { CommerceAnalytics, StripeCommerceProjection, StripeAnalyticsProvider } from "./contracts";
import { commerceContextSourceKey } from "./producer";

const PROVIDER_PAGE_SIZE = 100;
const TRANSACTION_NAMESPACE = { live: "stripe_live", test: "stripe_test" } as const;

export function createStripeCommerceProjection({ commerce, contexts }: { commerce: CommerceAnalytics; contexts: Pick<AnalyticsContexts, "readSource"> }): StripeCommerceProjection {
  return { projectStripeCheckoutStart, projectStripeCheckout, projectStripeInvoice, projectStripeRefunds, projectStripeSubscriptionEnd };

  async function projectStripeCheckoutStart({ session, purchase }: {
    session: Stripe.Checkout.Session;
    purchase: Purchase;
  }): Promise<void> {
    try {
      if (session.id === purchase.checkoutSessionId && session.url !== null) {
        await commerce.recordCheckout({ purchase, occurredAt: session.created * 1000 });
      }
    } catch {
      console.error("Commerce checkout start analytics projection failed");
    }
  }

  async function projectStripeInvoice({ invoice, lines, complete, purchase, paid, stripe }: {
    invoice: Stripe.Invoice;
    lines: readonly Stripe.InvoiceLineItem[];
    complete: boolean;
    purchase: Purchase;
    paid: boolean;
    stripe: StripeAnalyticsProvider;
  }): Promise<void> {
    try {
      const catalog = commerce.getCatalogItem({ productId: purchase.productRef.id, revision: purchase.productRef.revision });
      if (!catalog) {
        return;
      }
      const transaction = selectAnalyticsTransaction({
        namespace: TRANSACTION_NAMESPACE[purchase.binding.mode], kind: "subscription", invoiceId: invoice.id,
      });
      if (!transaction) {
        return;
      }
      const payments = await stripe.invoicePayments.list({ invoice: invoice.id, status: "paid", limit: PROVIDER_PAGE_SIZE });
      const paidAmountMinor = selectConfirmedInvoiceAmount({
        invoiceId: invoice.id, currency: invoice.currency.toUpperCase(), invoiceAmountMinor: invoice.amount_paid,
        complete: complete && !payments.has_more && invoice.status === "paid",
        payments: payments.data.map((payment) => ({
          id: payment.id, invoiceId: providerObjectId(payment.invoice), currency: payment.currency.toUpperCase(),
          status: payment.status, kind: payment.payment.type, amountMinor: payment.amount_paid ?? 0,
        })),
      });
      const mapped = selectNativeCommerceLines({
        binding: purchase.binding, itemId: catalog.item.item_id, currency: catalog.currency, complete,
        lines: lines.map((line) => ({
          id: line.id, productId: line.pricing?.price_details?.product,
          priceId: providerObjectId(line.pricing?.price_details?.price), quantity: line.quantity ?? 0,
          currency: line.currency.toUpperCase(), amountMinor: line.amount,
          proration: !line.parent?.subscription_item_details || line.parent.subscription_item_details.proration
            || (line.quantity_decimal !== null && Number(line.quantity_decimal) !== line.quantity),
        })),
      });
      if (paidAmountMinor === null || !mapped) {
        console.info("Commerce analytics skipped", { reason: paidAmountMinor === null ? "invoice_receipt_incomplete" : "unsupported_native_lines" });
        return;
      }
      const selection = selectCommercePurchase({
        source: "native_purchase", transaction, status: paid ? "paid" : "pending", paidAmountMinor,
        currency: invoice.currency.toUpperCase(), lines: mapped, complete: true,
        amountsReconciled: false, policy: commerce.policy,
      });
      if (selection.event && selection.sourceKey && invoice.status_transitions.paid_at) {
        await commerce.recordProjection({
          event: selection.event, sourceKey: selection.sourceKey, occurredAt: invoice.status_transitions.paid_at * 1000,
          contextId: await contexts.readSource(commerceContextSourceKey(purchase.id)), sourceSurface: "provider",
        });
      }
    } catch {
      console.error("Commerce invoice analytics projection failed");
    }
  }

  async function projectStripeCheckout({ session, lines, complete, purchase, paid, stripe }: {
    session: Stripe.Checkout.Session;
    lines: readonly Stripe.LineItem[];
    complete: boolean;
    purchase: Purchase;
    paid: boolean;
    stripe: StripeAnalyticsProvider;
  }): Promise<void> {
    try {
      const paymentIntentId = providerObjectId(session.payment_intent);
      const catalog = commerce.getCatalogItem({ productId: purchase.productRef.id, revision: purchase.productRef.revision });
      if (!paymentIntentId || !catalog) {
        return;
      }
      const transaction = selectAnalyticsTransaction({
        namespace: TRANSACTION_NAMESPACE[purchase.binding.mode], kind: "one_time", paymentIntentId,
      });
      if (!transaction) {
        return;
      }
      const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
      const mapped = intent.currency.toUpperCase() === catalog.currency ? selectNativeCommerceLines({
        binding: purchase.binding, itemId: catalog.item.item_id, currency: catalog.currency, complete,
        lines: lines.map((line) => ({
          id: line.id, productId: line.price ? providerObjectId(line.price.product) : undefined,
          priceId: line.price?.id, quantity: line.quantity ?? 0, currency: line.currency.toUpperCase(),
          amountMinor: line.amount_total, proration: false, netAmountMinor: line.amount_total - line.amount_tax,
        })),
      }) : null;
      if (!mapped) {
        return;
      }
      const taxMinor = lines.reduce((sum, line) => sum + line.amount_tax, 0);
      const selection = selectCommercePurchase({
        source: "native_purchase", transaction, status: paid && intent.status === "succeeded" ? "paid" : "pending",
        paidAmountMinor: intent.amount_received, currency: intent.currency.toUpperCase(), lines: mapped,
        complete: true, amountsReconciled: true, taxMinor, policy: commerce.policy,
      });
      if (selection.event && selection.sourceKey) {
        const chargeId = providerObjectId(intent.latest_charge);
        const charge = chargeId ? await stripe.charges.retrieve(chargeId) : null;
        if (!charge || !charge.paid || !charge.captured || providerObjectId(charge.payment_intent) !== intent.id) {
          return;
        }
        await commerce.recordProjection({
          event: selection.event, sourceKey: selection.sourceKey, occurredAt: charge.created * 1000,
          contextId: await contexts.readSource(commerceContextSourceKey(purchase.id)), sourceSurface: "provider",
        });
      }
    } catch {
      console.error("Commerce checkout payment analytics projection failed");
    }
  }

  async function projectStripeRefunds({ charge, originals, stripe }: {
    charge: Stripe.Charge;
    originals: readonly { purchaseId: string; fact: PaymentFact }[];
    stripe: StripeAnalyticsProvider;
  }): Promise<void> {
    try {
      const original = selectRefundOriginal(originals);
      if (typeof original === "string") {
        console.info("Commerce analytics skipped", { reason: original });
        return;
      }
      if (!original) {
        return;
      }
      const intentId = providerObjectId(charge.payment_intent);
      if (original.transaction.kind === "payment_intent" && original.transaction.id !== intentId) {
        return;
      }
      if (original.transaction.kind === "invoice") {
        if (!intentId) {
          return;
        }
        const allocations = await stripe.invoicePayments.list({
          payment: { type: "payment_intent", payment_intent: intentId }, limit: PROVIDER_PAGE_SIZE,
        });
        const invoiceId = selectRefundInvoiceAllocation({
          payments: allocations.data.map((payment) => ({
            invoiceId: providerObjectId(payment.invoice), status: payment.status, amountMinor: payment.amount_paid ?? 0,
          })),
          complete: !allocations.has_more,
        });
        if (invoiceId !== original.transaction.id) {
          console.info("Commerce analytics skipped", { reason: "refund_allocation_unknown" });
          return;
        }
      }
      const refunds = await stripe.refunds.list({ charge: charge.id, limit: PROVIDER_PAGE_SIZE });
      if (refunds.has_more) {
        return;
      }
      const selections = selectCommerceRefunds({
        source: "native_purchase", transaction: original.transaction, currency: charge.currency.toUpperCase(),
        refunds: refunds.data.filter((refund) => refund.status === "succeeded" && refund.currency === charge.currency
          && providerObjectId(refund.charge) === charge.id).map((refund) => ({
          id: refund.id, status: "succeeded" as const, amountMinor: refund.amount, occurredAt: refund.created * 1000,
        })),
        policy: commerce.policy,
      });
      await commerce.recordRefundSelections({
        selections, contextId: await contexts.readSource(commerceContextSourceKey(original.purchaseId)), sourceSurface: "provider",
      });
    } catch {
      console.error("Commerce refund analytics projection failed");
    }
  }

  async function projectStripeSubscriptionEnd({ subscription, purchase, eventId, occurredAt }: {
    subscription: Stripe.Subscription;
    purchase: Purchase;
    eventId: string;
    occurredAt: number;
  }): Promise<void> {
    try {
      const catalog = commerce.getCatalogItem({ productId: purchase.productRef.id, revision: purchase.productRef.revision });
      if (!catalog || subscription.status !== "canceled" || subscription.ended_at === null
        || subscription.ended_at * 1000 > occurredAt) {
        return;
      }
      const selection = selectSubscriptionStatusChange({
        source: "native_purchase", subscriptionId: subscription.id, eventId, previousStatus: null,
        status: "canceled", confirmedTransition: true, itemId: catalog.item.item_id, occurredAt,
        policy: commerce.policy,
      });
      if (selection.event && selection.sourceKey) {
        await commerce.recordProjection({
          event: selection.event, sourceKey: selection.sourceKey, occurredAt: subscription.ended_at * 1000,
          contextId: await contexts.readSource(commerceContextSourceKey(purchase.id)), sourceSurface: "provider",
        });
      }
    } catch {
      console.error("Commerce subscription analytics projection failed");
    }
  }

}

function selectRefundOriginal(originals: readonly { purchaseId: string; fact: PaymentFact }[]): { purchaseId: string; transaction: AnalyticsTransaction } | "refund_context_ambiguous" | "refund_allocation_unknown" | null {
  const uniqueTransactions = new Map<string, { purchaseId: string; transaction: AnalyticsTransaction }>();
  for (const original of originals) {
    const transaction = selectAnalyticsTransaction({
      namespace: TRANSACTION_NAMESPACE[original.fact.mode], kind: original.fact.invoiceId ? "subscription" : "one_time",
      invoiceId: original.fact.invoiceId, paymentIntentId: original.fact.paymentIntentId,
    });
    if (!transaction) {
      return null;
    }
    const transactionKey = `${transaction.kind}:${transaction.id}`;
    const previous = uniqueTransactions.get(transactionKey);
    if (previous && previous.purchaseId !== original.purchaseId) {
      return "refund_context_ambiguous";
    }
    uniqueTransactions.set(transactionKey, { purchaseId: original.purchaseId, transaction });
  }
  // A charge covering several invoices needs an explicit refund allocation, absent from billing facts.
  return uniqueTransactions.size === 1 ? [...uniqueTransactions.values()][0] : "refund_allocation_unknown";
}

function providerObjectId(value: string | { id: string } | null | undefined): string | undefined {
  return typeof value === "string" ? value : value?.id;
}
