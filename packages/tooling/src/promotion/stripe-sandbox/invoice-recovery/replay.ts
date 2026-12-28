/** @aiPurpose Replay only retrieved original invoice events through the existing local signed webhook. */
import type Stripe from "stripe";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { assertSandboxInvoiceEvent } from "../subscription-renewal/evidence";
import type { SandboxRecoveryPlan } from "./plan";

/** @aiUsage These are locally signed original-event replays, distinct from the independent CLI listener200 proof. */
export async function replaySandboxInvoiceEvents({ stripe, plan, invoiceId, events, baseUrl, secret }: {
  stripe: Stripe; plan: SandboxRecoveryPlan; invoiceId: string; events: readonly Stripe.Event[]; baseUrl: URL; secret: string;
}) {
  check(["127.0.0.1", "localhost", "[::1]"].includes(baseUrl.hostname) && secret.startsWith("whsec_")
    && events.length > 0 && events.length <= 4, "local_replay_authority");
  check(stripe.getApiField("version") === plan.scope.apiVersion, "request_version");
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  check(account.id === plan.scope.accountId && !balance.livemode, "provider_scope");
  const invoice = await stripe.invoices.retrieve(invoiceId);
  const receipts = [];
  for (const observed of events) {
    const event = await stripe.events.retrieve(observed.id);
    const expectedType = observed.type === "invoice.paid" ? "invoice.paid"
      : plan.experiment === "decline" || observed.type === "invoice.payment_failed" ? "invoice.payment_failed" : "invoice.payment_action_required";
    check(event.id === observed.id && observed.type === expectedType && canonical(immutableEvent(event)) === canonical(immutableEvent(observed)), "original_replay_event");
    assertSandboxInvoiceEvent({ scope: plan.scope, event, invoice, expectedType, wallObservedAtSeconds: Math.floor(Date.now() / 1000) });
    const payload = JSON.stringify(event);
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const response = await fetch(new URL("/api/stripe/webhook", baseUrl), { method: "POST", redirect: "error",
      headers: { "content-type": "application/json", "stripe-signature": signature }, body: payload });
    check(response.status === 200, "original_replay_refused");
    receipts.push({ kind: "locally_signed_original_event_replay", eventId: event.id, status: response.status });
  }
  return receipts;
}

// Delivery progress changes after endpoint acknowledgements; signed business content remains immutable.
function immutableEvent(event: Stripe.Event) {
  const { pending_webhooks, ...original } = event;
  check(Number.isSafeInteger(pending_webhooks) && pending_webhooks >= 0, "event_delivery_progress");
  return original;
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_invoice_recovery_replay:" + code);
  }
}
