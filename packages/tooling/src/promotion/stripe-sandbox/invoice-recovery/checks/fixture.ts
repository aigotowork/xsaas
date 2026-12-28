/** @aiPurpose Simulate the pinned SDK HTTP contract; this fixture never calls a network provider. */
import Stripe from "stripe";
import { renewalFixture } from "../../subscription-renewal/fixtures";
import { planSandboxInvoiceRecovery, type SandboxRecoveryExperiment } from "../plan";
import type { SandboxRenewalProviderEvidence } from "../../subscription-renewal/evidence";

export function recoveryFixture({ directory, experiment = "decline", accepted = renewalFixture().evidence, dualAuthentication = false }: {
  directory: string; experiment?: SandboxRecoveryExperiment; accepted?: SandboxRenewalProviderEvidence; dualAuthentication?: boolean;
}) {
  const scope = accepted.advance.scope;
  const plan = planSandboxInvoiceRecovery({ scope, accepted, experiment, preparedAt: Date.now() });
  const thirdLine = { ...accepted.lines[0], id: "il_third", invoice: "in_third", period: { start: plan.boundary, end: plan.boundary + 30 * 86400 } };
  const third: Stripe.Invoice = { ...accepted.invoice, id: "in_third", status: "draft", created: plan.boundary, attempted: false, amount_paid: 0,
    amount_remaining: scope.amountMinor, automatically_finalizes_at: plan.boundary + 3600,
    lines: { ...accepted.invoice.lines, data: [thirdLine] }, status_transitions: { ...accepted.invoice.status_transitions, paid_at: null } };
  const subscription = structuredClone(accepted.origin.subscription);
  const clock = structuredClone(accepted.clock);
  const customer = structuredClone(accepted.origin.customer);
  const methods = new Map<string, { id: string; object: string; type: string; customer: string | null; livemode: boolean; metadata: Record<string, string> }>();
  const writes: { path: string; body: URLSearchParams; key: string | null; version: string | null }[] = [];
  const requests: { path: string; query: URLSearchParams; method: string }[] = [];
  const originals: Stripe.Event[] = [];
  const createdByKey = new Map<string, string>();
  const control = { thirdCreated: false, paid: false, losePayReply: false, loseMethodReply: false, truncated: false, accountId: scope.accountId, live: false, foreignFourth: false,
    eventApiVersion: scope.apiVersion, legacyEventShape: false, readInvoiceId: third.id, readCustomerId: scope.customerId };
  const charge = { id: "ch_third", object: "charge", paid: true, status: "succeeded", currency: scope.currency,
    customer: scope.customerId, livemode: false, amount_captured: scope.amountMinor, amount_refunded: 0, disputed: false };
  function event(type: "invoice.paid" | "invoice.payment_failed" | "invoice.payment_action_required") {
    originals.push({ id: type === "invoice.paid" ? "evt_third_paid"
      : type === "invoice.payment_action_required" && dualAuthentication ? "evt_third_action" : "evt_third_failed", object: "event", type, api_version: control.eventApiVersion,
      account: scope.accountId, livemode: false, created: Math.floor(Date.now() / 1000), pending_webhooks: 1, request: null,
      data: { object: control.legacyEventShape ? Object.assign(structuredClone(third), { parent: null, subscription: scope.subscriptionId }) : structuredClone(third) } });
  }
  const fetcher: typeof fetch = async (request, init) => {
    const url = new URL(String(request));
    const path = url.pathname;
    const method = init?.method ?? "GET";
    requests.push({ path, query: new URLSearchParams(url.search), method });
    const body = new URLSearchParams(String(init?.body ?? ""));
    if (method !== "GET") {
      const headers = new Headers(init?.headers);
      writes.push({ path, body, key: headers.get("idempotency-key"), version: headers.get("stripe-version") });
    }
    function list(data: unknown[]) {
      return { object: "list", url: path, has_more: control.truncated, data };
    }
    let result: unknown;
    const origin = originResponse({ path, method, body });
    if (origin !== undefined) {
      result = origin;
    } else if (path === "/v1/invoices") {
      result = list(invoicePopulation());
    } else if (path === "/v1/invoices/in_third") {
      result = { ...third, id: control.readInvoiceId, customer: control.readCustomerId };
    } else if (path === "/v1/invoices/in_third/lines") {
      result = list([thirdLine]);
    } else if (path === "/v1/invoices/in_third/pay") {
      settleOriginalInvoice();
      result = third;
    } else if (path === "/v1/invoice_payments" || path === "/v1/payment_intents/pi_third") {
      result = cashResponse({ path, url });
    } else if (path === "/v1/events") {
      result = list(originals.filter((item) => item.type === url.searchParams.get("type")));
    } else if (path.startsWith("/v1/events/")) {
      result = originals.find((item) => path.endsWith(item.id));
    } else if (path.startsWith("/v1/payment_methods")) {
      result = methodResponse({ path, body, key: new Headers(init?.headers).get("idempotency-key") });
    } else {
      throw new Error("unexpected_fixture_request:" + method + ":" + path);
    }
    return new Response(JSON.stringify(result), { status: 200, headers: { "content-type": "application/json" } });
  };
  function originResponse({ path, method, body }: { path: string; method: string; body: URLSearchParams }) {
    function list(data: unknown[]) {
      return { object: "list", url: path, has_more: control.truncated, data };
    }
    let result: unknown;
    if (path === "/v1/account") {
      result = { id: control.accountId, object: "account" };
    } else if (path === "/v1/balance") {
      result = { object: "balance", livemode: control.live };
    } else if (path === "/v1/customers/" + scope.customerId) {
      result = customer;
    } else if (path === "/v1/subscriptions/" + scope.subscriptionId) {
      if (method === "POST") {
        subscription.default_payment_method = body.get("default_payment_method");
      }
      if (method === "DELETE") {
        subscription.status = "canceled";
      }
      result = subscription;
    } else if (path === "/v1/subscriptions") {
      result = list([subscription]);
    } else if (path === "/v1/subscription_schedules" || path === "/v1/quotes" || path === "/v1/refunds") {
      result = list([]);
    } else if (path === "/v1/test_helpers/test_clocks/" + plan.clockId) {
      result = clock;
    } else if (path.endsWith("/advance")) {
      advanceClock(Number(body.get("frozen_time")));
      result = clock;
    }
    return result;
  }
  function invoicePopulation() {
    return [accepted.origin.invoice, accepted.invoice, ...(control.thirdCreated ? [third] : []),
      ...(control.foreignFourth ? [{ ...third, id: "in_fourth" }] : [])]
      .map((invoice) => ({ ...invoice, discounts: invoice.discounts.map((discount) => typeof discount === "string" ? discount : discount.id) }));
  }
  function advanceClock(target: number) {
      clock.frozen_time = target;
      if (!control.thirdCreated) {
        control.thirdCreated = true;
        subscription.items.data[0].current_period_start = plan.boundary;
        subscription.items.data[0].current_period_end = thirdLine.period.end;
      } else if (third.status === "draft") {
        third.status = "open";
        third.attempted = true;
        subscription.status = "past_due";
        if (experiment === "authentication" && dualAuthentication) {
          event("invoice.payment_failed");
        }
        event(experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required");
      }
  }
  function settleOriginalInvoice() {
      control.paid = true;
      third.status = "paid";
      third.amount_paid = scope.amountMinor;
      third.amount_remaining = 0;
      third.status_transitions.paid_at = clock.frozen_time;
      subscription.status = "active";
      event("invoice.paid");
      if (control.losePayReply) {
        control.losePayReply = false;
        throw new Error("lost_after_original_invoice_paid");
      }
  }
  function cashResponse({ path, url }: { path: string; url: URL }) {
    let result: unknown;
    function list(data: unknown[]) {
      return { object: "list", url: path, has_more: control.truncated, data };
    }
    if (path === "/v1/invoice_payments") {
      result = list(!control.paid && url.searchParams.get("status") === "paid" ? [] : [{ id: "inpay_third", object: "invoice_payment",
        invoice: third.id, status: control.paid ? "paid" : "open", amount_paid: control.paid ? scope.amountMinor : null,
        amount_requested: scope.amountMinor, currency: scope.currency, livemode: false, payment: { type: "payment_intent", payment_intent: "pi_third" } }]);
    } else if (path === "/v1/payment_intents/pi_third") {
      result = paymentIntentResponse();
    }
    return result;
  }
  function paymentIntentResponse() {
    return { id: "pi_third", object: "payment_intent", customer: scope.customerId, livemode: false, currency: scope.currency,
        amount: scope.amountMinor, amount_received: control.paid ? scope.amountMinor : 0,
        status: control.paid ? "succeeded" : experiment === "decline" ? "requires_payment_method" : "requires_action",
        last_payment_error: control.paid || experiment !== "decline" ? null : { code: "card_declined" },
        next_action: !control.paid && experiment === "authentication" ? { type: "use_stripe_sdk" } : null,
        latest_charge: control.paid ? charge : null, client_secret: "pi_source_fixture_secret_not_for_evidence" };
  }
  function methodResponse({ path, body, key }: { path: string; body: URLSearchParams; key: string | null }) {
    let result: unknown;
    if (path === "/v1/payment_methods") {
      if (key && createdByKey.has(key)) {
        return methods.get(createdByKey.get(key)!);
      }
      const id = "pm_owned_" + methods.size;
      const metadata = Object.fromEntries([...body].filter(([key]) => key.startsWith("metadata[")).map(([key, value]) => [key.slice(9, -1), value]));
      const created = { id, object: "payment_method", type: "card", customer: null, livemode: false, metadata };
      methods.set(id, created);
      if (key) {
        createdByKey.set(key, id);
      }
      if (control.loseMethodReply) {
        control.loseMethodReply = false;
        throw new Error("lost_after_method_creation");
      }
      result = created;
    } else if (path.startsWith("/v1/payment_methods/")) {
      const id = path.split("/")[3];
      const paymentMethod = methods.get(id);
      if (!paymentMethod) {
        throw new Error("unknown_fixture_method");
      }
      if (path.endsWith("/attach")) {
        paymentMethod.customer = body.get("customer");
      }
      if (path.endsWith("/detach")) {
        paymentMethod.customer = null;
      }
      result = paymentMethod;
    }
    return result;
  }
  const stripe = new Stripe("sk_test_fake_source_unit", { apiVersion: "2026-08-26.dahlia", maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(fetcher) });
  return { stripe, plan, accepted, directory, writes, requests, control, third, thirdLine, originals, methods };
}
