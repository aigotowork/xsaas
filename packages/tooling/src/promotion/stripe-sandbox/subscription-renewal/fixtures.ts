/** @aiPurpose Share externally simulated Stripe replies for focused clock and lineage units. */
import Stripe from "stripe";
import { normalizeInvoicePayment } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import type { CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { referralPaymentIdentity, selectReferralPayment } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import type { ReferralPaymentEnrollment, ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralSandboxEvidence, ReferralSandboxRecords, ReferralSandboxRow } from "../referral-payments/evidence";

import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import type { SandboxSubscriptionOrigin, SandboxSubscriptionScope, SandboxRenewalProviderEvidence } from "./evidence";

export function renewalFixture({ discountedFirst = false }: { discountedFirst?: boolean } = {}) {
  const start = Math.floor(Date.now() / 1000) - 60;
  const end = start + 31 * 86_400;
  const scope: SandboxSubscriptionScope = { runId: "p2-unit", runStartedAtSeconds: start - 60, accountId: "acct_unit", mode: "test",
    apiVersion: "2026-08-26.dahlia", buyerUserId: "buyer", buyerWorkspaceId: "workspace", purchaseId: "purchase",
    checkoutSessionId: "cs_test_original", customerId: "cus_original", subscriptionId: "sub_original", subscriptionItemId: "si_original",
    firstInvoiceId: "in_original", productId: "prod_original", priceId: "price_original", productRef: { id: "native-product", revision: 1 },
    currency: "usd", amountMinor: discountedFirst ? 500 : 1000, interval: "month" };
  const discountMinor = discountedFirst ? 63 : 0;
  const firstPaidMinor = scope.amountMinor - discountMinor;
  const discount: Stripe.Discount = { id: "di_first", object: "discount", source: { type: "coupon", coupon: "coupon_first" },
    promotion_code: "promo_first", checkout_session: null, customer: scope.customerId, customer_account: null,
    invoice: null, invoice_item: null, subscription: scope.subscriptionId, subscription_item: null, start, end: null };
  const line: Stripe.InvoiceLineItem = { id: "il_first", object: "line_item", amount: scope.amountMinor, subtotal: scope.amountMinor, currency: "usd", quantity: 1, quantity_decimal: null,
    discount_amounts: discountedFirst ? [{ amount: discountMinor, discount: structuredClone(discount) }] : [],
    taxes: [], pretax_credit_amounts: [], discounts: discountedFirst ? [structuredClone(discount)] : [],
    pricing: { type: "price_details", unit_amount_decimal: null, price_details: { price: scope.priceId, product: scope.productId } },
    parent: { type: "subscription_item_details", invoice_item_details: null, subscription_item_details: { subscription_item: scope.subscriptionItemId,
      subscription: scope.subscriptionId, invoice_item: null, proration: false, proration_details: null } },
    description: null, discountable: true, invoice: scope.firstInvoiceId, livemode: false, metadata: {}, subscription: scope.subscriptionId,
    period: { start, end } };
  const invoice = stripeInvoice({ id: scope.firstInvoiceId, customer: scope.customerId, created: start, billing_reason: "subscription_create",
    parent: { type: "subscription_details", quote_details: null, subscription_details: { metadata: {}, subscription: scope.subscriptionId } },
    amount_due: firstPaidMinor, amount_paid: firstPaidMinor, total: firstPaidMinor, subtotal: scope.amountMinor,
    discounts: discountedFirst ? [structuredClone(discount)] : [],
    total_discount_amounts: discountedFirst ? [{ amount: discountMinor, discount: discount.id }] : [],
    ending_balance: 0, lines: { object: "list", url: "/lines", has_more: false, data: [line] },
    period_start: start, period_end: end, status_transitions: { paid_at: start, finalized_at: start, voided_at: null, marked_uncollectible_at: null } });
  const price: Stripe.Price = { id: scope.priceId, object: "price", active: true, billing_scheme: "per_unit", created: start,
    product: scope.productId, livemode: false, currency: "usd", unit_amount: scope.amountMinor, unit_amount_decimal: null, custom_unit_amount: null,
    lookup_key: null, metadata: {}, nickname: null, tax_behavior: "unspecified", tiers_mode: null, transform_quantity: null, type: "recurring",
    recurring: { interval: "month", interval_count: 1, meter: null, trial_period_days: null, usage_type: "licensed" } };
  const plan: Stripe.Plan = { id: scope.priceId, object: "plan", active: true, amount: scope.amountMinor, amount_decimal: null, billing_scheme: "per_unit",
    created: start, currency: "usd", interval: "month", interval_count: 1, livemode: false, metadata: {}, meter: null, nickname: null,
    product: scope.productId, tiers_mode: null, transform_usage: null, trial_period_days: null, usage_type: "licensed" };
  const subscription: Stripe.Subscription = { id: scope.subscriptionId, object: "subscription", customer: scope.customerId, livemode: false,
    created: start, status: "active", pending_update: null, trial_start: null, trial_end: null, schedule: null, test_clock: null,
    application: null, application_fee_percent: null, automatic_tax: { enabled: false, liability: null, disabled_reason: null },
    billing_cycle_anchor: start, billing_cycle_anchor_config: null, billing_mode: { type: "classic", flexible: null },
    billing_schedules: [], billing_thresholds: null, cancel_at: null, cancel_at_period_end: false, canceled_at: null, cancellation_details: null,
    collection_method: "charge_automatically", currency: "usd", customer_account: null, days_until_due: null, default_payment_method: null,
    default_source: null, description: null, discounts: [], ended_at: null, latest_invoice: scope.firstInvoiceId, managed_payments: null,
    invoice_settings: { account_tax_ids: null, custom_fields: null, description: null, footer: null, issuer: { type: "self" } },
    metadata: {}, next_pending_invoice_item_invoice: null, on_behalf_of: null, pause_collection: null, payment_settings: null,
    pending_invoice_item_interval: null, pending_setup_intent: null, start_date: start, transfer_data: null, trial_settings: null,
    items: { object: "list", url: "/subscription_items", has_more: false, data: [{ id: scope.subscriptionItemId, object: "subscription_item",
      quantity: 1, current_period_start: start, current_period_end: end, price, plan, created: start, billing_thresholds: null,
      discounts: [], metadata: {}, subscription: scope.subscriptionId, tax_rates: [] }] } };
  const customer: Stripe.Customer = { id: scope.customerId, object: "customer", livemode: false, created: start,
    metadata: { teamId: scope.buyerWorkspaceId }, test_clock: null, balance: 0, default_source: null, description: null, email: null,
    invoice_settings: { custom_fields: null, default_payment_method: null, footer: null, rendering_options: null }, shipping: null };
  const origin: SandboxSubscriptionOrigin = { session: stripeCheckoutSession({ id: scope.checkoutSessionId, mode: "subscription", created: start,
    client_reference_id: scope.purchaseId, customer: scope.customerId, subscription: scope.subscriptionId, invoice: scope.firstInvoiceId,
    amount_subtotal: scope.amountMinor, amount_total: firstPaidMinor,
    total_details: { amount_discount: discountMinor, amount_tax: 0, amount_shipping: 0 } }),
    customer, subscription, invoice, lines: [line], subscriptions: [subscription], schedules: [], quotes: [] };
  const clock: Stripe.TestHelpers.TestClock = { id: "clock_owned", object: "test_helpers.test_clock", created: start, frozen_time: end, livemode: false,
    status: "ready", status_details: {}, name: "promotion:" + scope.runId + ":" + scope.purchaseId, deletes_after: end + 7 * 86_400 };
  const renewedLine = { ...line, discount_amounts: [], discounts: [], id: "il_renewal", invoice: "in_renewal", period: { start: end, end: end + 30 * 86_400 } };
  const renewedInvoice = { ...invoice, amount_due: scope.amountMinor, amount_paid: scope.amountMinor, total: scope.amountMinor,
    discounts: [], total_discount_amounts: [], id: "in_renewal", created: end, billing_reason: "subscription_cycle" as const,
    lines: { ...invoice.lines, data: [renewedLine] }, status_transitions: { ...invoice.status_transitions, paid_at: end, finalized_at: end } };
  const event: Stripe.InvoicePaidEvent = { id: "evt_renewal", object: "event", type: "invoice.paid", account: scope.accountId, api_version: scope.apiVersion,
    livemode: false, created: start + 1, pending_webhooks: 1, request: null, data: { object: invoiceReply({ invoice: renewedInvoice, expanded: false }) } };
  const payment: Stripe.InvoicePayment = { id: "inpay_renewal", object: "invoice_payment", invoice: renewedInvoice.id, status: "paid", amount_paid: scope.amountMinor,
    amount_requested: scope.amountMinor, created: end, is_default: true, status_transitions: { canceled_at: null, paid_at: end },
    currency: "usd", livemode: false, payment: { type: "payment_intent", payment_intent: "pi_renewal" } };
  const firstCash = { cashPaidMinor: firstPaidMinor, paymentIntentIds: ["pi_first"], chargeIds: ["ch_first"], refunds: [], refundedMinor: 0,
    disputed: false, disputeIds: [], reviewReasons: [] };
  const evidence: SandboxRenewalProviderEvidence = { origin: structuredClone(origin), clock, invoice: renewedInvoice,
    lines: [renewedLine], payments: [payment], events: [event],
    firstEvents: [{ ...event, id: "evt_first", created: start, data: { object: invoiceReply({ invoice, expanded: false }) } }],
    wallObservedAtSeconds: Math.floor(Date.now() / 1000), firstCash,
    renewalCash: { ...firstCash, cashPaidMinor: scope.amountMinor, paymentIntentIds: ["pi_renewal"], chargeIds: ["ch_renewal"] },
    advance: { schemaVersion: 1, scope, phase: "advance", preparedAt: Date.now(), clockId: clock.id, frozenTimeSeconds: end,
      baselineTimeSeconds: start + 120, idempotencyKey: "promotion-sandbox:p2-unit:purchase:clock:advance", name: clock.name! } };
  evidence.origin.customer.test_clock = clock.id;
  evidence.origin.subscription.test_clock = clock.id;
  return { scope, origin, clock, evidence, start, end };
}

/** A real pinned SDK serializes requests through this fake fetch; no network client is invoked. */
export function clockTransportFixture({ discountedFirst = false }: { discountedFirst?: boolean } = {}) {
  const fixture = renewalFixture({ discountedFirst });
  fixture.evidence = structuredClone(fixture.evidence);
  const writes: { path: string; body: string; key: string | null; version: string | null }[] = [];
  const requests: { path: string; query: URLSearchParams; method: string }[] = [];
  const control = { loseReply: false, loseAdvanceReply: false, advanceAsAdvancing: false, attachAsAdvancing: false,
    clock: null as Stripe.TestHelpers.TestClock | null, foreignSubscriptions: false, truncated: false,
    omitInvoiceExpansion: false, omitLineExpansion: false, truncatedLines: false, endlessLines: false };
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname;
    const headers = new Headers(init?.headers);
    const method = init?.method ?? "GET";
    requests.push({ path, query: new URLSearchParams(url.search), method });
    function list(data: unknown[]) {
      return { object: "list", url: path, data, has_more: control.truncated };
    }
    let result: unknown;
    if (path === "/v1/account") {
      result = { id: fixture.scope.accountId, object: "account" };
    } else if (path === "/v1/balance") {
      result = { object: "balance", livemode: false };
    } else if (path === "/v1/checkout/sessions/" + fixture.scope.checkoutSessionId) {
      result = fixture.origin.session;
    } else if (path === "/v1/customers/" + fixture.scope.customerId) {
      result = fixture.origin.customer;
    } else if (path === "/v1/subscriptions/" + fixture.scope.subscriptionId) {
      result = fixture.origin.subscription;
    } else if (["/v1/invoices", "/v1/invoice_payments", "/v1/payment_intents/", "/v1/refunds", "/v1/events"].some((prefix) => path.startsWith(prefix))) {
      result = monetaryResponse({ path, url });
    } else if (path === "/v1/subscriptions") {
      result = list(control.foreignSubscriptions ? [...fixture.origin.subscriptions, { id: "sub_foreign" }] : fixture.origin.subscriptions);
    } else if (path === "/v1/subscription_schedules" || path === "/v1/quotes") {
      result = list([]);
    } else if (isClockRequest({ path, method })) {
      result = clockResponse({ path, method, headers, body: String(init?.body) });
    } else {
      throw new Error("unexpected_fake_stripe_read:" + method + ":" + path);
    }
    return new Response(JSON.stringify(result), { status: 200, headers: { "content-type": "application/json" } });
  };
  function clockResponse({ path, method, headers, body }: { path: string; method: string; headers: Headers; body: string }) {
    let result: unknown;
    if (path === "/v1/test_helpers/test_clocks" && method === "POST") {
      const parameters = new URLSearchParams(body);
      writes.push({ path, body, key: headers.get("idempotency-key"), version: headers.get("stripe-version") });
      control.clock = attachmentClock({ template: fixture.clock, target: Number(parameters.get("frozen_time")), name: parameters.get("name"),
        pending: control.attachAsAdvancing, nowSeconds: Math.floor(Date.now() / 1000) });
      fixture.origin.customer.test_clock = control.clock.id;
      fixture.origin.subscription.test_clock = control.clock.id;
      result = control.clock;
      if (control.loseReply) {
        control.loseReply = false;
        throw new Error("lost_after_clock_accepted");
      }
    } else if (path === "/v1/test_helpers/test_clocks/clock_owned") {
      result = control.clock;
    } else if (path === "/v1/test_helpers/test_clocks/clock_owned/advance") {
      const parameters = new URLSearchParams(body);
      writes.push({ path, body, key: headers.get("idempotency-key"), version: headers.get("stripe-version") });
      const clock = control.clock!;
      const target = Number(parameters.get("frozen_time"));
      control.clock = { ...clock, status: control.advanceAsAdvancing ? "advancing" : "ready",
        frozen_time: control.advanceAsAdvancing ? clock.frozen_time : target,
        status_details: control.advanceAsAdvancing ? { advancing: { target_frozen_time: target } } : {} };
      result = control.clock;
      if (control.loseAdvanceReply) {
        control.loseAdvanceReply = false;
        throw new Error("lost_after_advance_accepted");
      }
    }
    return result;
  }
  function monetaryResponse({ path, url }: { path: string; url: URL }) {
    const expand = [...url.searchParams].filter(([key]) => key.startsWith("expand[")).map(([, value]) => value);
    function list(data: unknown[]) {
      return { object: "list", url: path, data, has_more: control.truncated };
    }
    const invoices = [fixture.origin.invoice, fixture.evidence.invoice];
    if (path === "/v1/invoices") {
      return list(invoices.map((invoice) => invoiceReply({ invoice, expanded: false })));
    }
    if (path === "/v1/events") {
      return list([...fixture.evidence.firstEvents, ...fixture.evidence.events]);
    }
    if (path === "/v1/refunds") {
      return list([]);
    }
    if (path.startsWith("/v1/payment_intents/")) {
      const first = path.endsWith("pi_first");
      const invoice = first ? fixture.origin.invoice : fixture.evidence.invoice;
      return { id: first ? "pi_first" : "pi_renewal", object: "payment_intent", status: "succeeded", customer: fixture.scope.customerId,
        amount: invoice.amount_paid, amount_received: invoice.amount_paid, currency: invoice.currency, livemode: false,
        latest_charge: { id: first ? "ch_first" : "ch_renewal", object: "charge", status: "succeeded", paid: true,
          customer: fixture.scope.customerId, currency: invoice.currency, livemode: false, amount_captured: invoice.amount_paid,
          amount_refunded: 0, disputed: false } };
    }
    if (path === "/v1/invoice_payments") {
      const first = url.searchParams.get("invoice") === fixture.scope.firstInvoiceId;
      return list([first ? { ...fixture.evidence.payments[0], id: "inpay_first", invoice: fixture.scope.firstInvoiceId,
        amount_paid: fixture.origin.invoice.amount_paid, amount_requested: fixture.origin.invoice.amount_due,
        payment: { type: "payment_intent", payment_intent: "pi_first" } } : fixture.evidence.payments[0]]);
    }
    const invoice = invoices.find((item) => path === "/v1/invoices/" + item.id || path === "/v1/invoices/" + item.id + "/lines");
    if (!invoice) {
      throw new Error("unknown_fixture_invoice:" + path);
    }
    return monetaryInvoiceResponse({ invoice, path, url, expand });
  }
  function monetaryInvoiceResponse({ invoice, path, url, expand }: {
    invoice: Stripe.Invoice; path: string; url: URL; expand: string[];
  }) {
    function list(data: unknown[]) {
      return { object: "list", url: path, data, has_more: control.truncated };
    }
    if (path.endsWith("/lines")) {
      const lines = invoice.id === fixture.scope.firstInvoiceId ? fixture.origin.lines : fixture.evidence.lines;
      const cursor = url.searchParams.get("starting_after");
      const rows = control.endlessLines ? [{ ...lines[0], id: (cursor ?? lines[0].id) + "_next" }] : lines;
      return { ...list(rows.map((line) => lineReply({ line, expand: control.omitLineExpansion ? [] : expand }))),
        has_more: control.truncated || control.truncatedLines || control.endlessLines };
    }
    return invoiceReply({ invoice, expanded: !control.omitInvoiceExpansion && expand.includes("discounts") });
  }
  const stripe = new Stripe("sk_test_fake_source_unit", { apiVersion: "2026-08-26.dahlia", maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(fetcher) });
  return { ...fixture, stripe, writes, requests, control };
}

function isClockRequest({ path, method }: { path: string; method: string }) {
  return path === "/v1/test_helpers/test_clocks" && method === "POST"
    || path === "/v1/test_helpers/test_clocks/clock_owned" || path === "/v1/test_helpers/test_clocks/clock_owned/advance";
}

export function nativeRenewalFixture({ discountedFirst = false }: { discountedFirst?: boolean } = {}) {
  const { scope, evidence: provider, start, end } = renewalFixture({ discountedFirst });
  const discountSnapshot: CheckoutDiscountSnapshot | undefined = discountedFirst ? {
    provider: "stripe", accountId: scope.accountId, mode: "test", campaignId: "discount-campaign", campaignRevision: 1, ruleKey: "once",
    actorId: scope.buyerUserId, campaignClaimLimit: 1, userClaimLimit: 1, combinesWithReferral: true, resourceId: "discount-resource",
    couponId: "coupon_first", promotionCodeId: "promo_first", productRef: scope.productRef, productId: scope.productId, priceId: scope.priceId,
    interval: "month", quantity: 1, currency: scope.currency, baseAmountMinor: 500, expectedDiscountMinor: 63, expectedTotalMinor: 437,
    admittedAt: (start - 1) * 1000, createBefore: (start + 1800) * 1000,
  } : undefined;
  provider.clock.frozen_time = end + 120;
  provider.advance = { ...provider.advance, frozenTimeSeconds: end + 120, purpose: "maturity", boundaryTimeSeconds: end,
    baselineTimeSeconds: end, renewalInvoiceId: provider.invoice.id };
  const payments = [provider.origin.invoice, provider.invoice].map((invoice, index) => normalizeInvoicePayment({
    scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    owner: { source: "native_checkout", target: { workspaceId: scope.buyerWorkspaceId }, buyerId: scope.buyerUserId,
      purchaseId: scope.purchaseId, productRefs: [scope.productRef], discountSnapshot, nativeLine: { productId: scope.productId, priceId: scope.priceId, quantity: 1 } },
    ...(index === 0 ? { checkoutSessionId: scope.checkoutSessionId } : {}),
    invoice, lines: index === 0 ? provider.origin.lines : provider.lines,
    cash: index === 0 ? provider.firstCash : provider.renewalCash, eventId: index === 0 ? "evt_first" : provider.events[0].id,
    eventCreatedAt: (index === 0 ? provider.firstEvents[0] : provider.events[0]).created * 1000,
    observedAt: provider.wallObservedAtSeconds * 1000, complete: true,
  }));
  const enrollment: ReferralPaymentEnrollment = { enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1,
    ruleKey: "rebate", buyerUserId: scope.buyerUserId, buyerWorkspaceId: scope.buyerWorkspaceId, registeredAt: start * 1000,
    startsAt: start * 1000, paymentsUntil: (start + 90 * 86_400) * 1000,
    target: { workspaceId: "referrer-workspace", userId: "referrer" },
    providerScope: { provider: "stripe", accountId: scope.accountId, mode: "test" }, rule: {
      firstPayments: 2, paymentWindowSeconds: 90 * 86_400, waitingSeconds: 120, combinesWithDiscount: true, productRefs: [scope.productRef],
      reward: { kind: "amount_ratio", packageRef: { id: "rebate", revision: 1 }, currency: "usd", quantityNumerator: 1,
        minorDenominator: 100, maximumQuantity: 100, budgetUnitsPerQuantity: 1 },
    } };
  const history = { complete: true, payments: payments.map((paid) => ({ provider: "stripe" as const, accountId: scope.accountId, mode: "test" as const,
    canonicalPaymentId: paid.paymentId, buyerUserId: scope.buyerUserId, workspaceId: scope.buyerWorkspaceId, productRefs: paid.productRefs,
    currency: paid.currency!.toLowerCase(), eligibleCashMinor: paid.eligibleCashMinor, refundedEligibleMinor: paid.eligibleRefundedMinor,
    hasDiscount: paid.discounts.length > 0 || paid.discountMinor! > 0, discountAllowsReferral: paid.discountAllowsReferral ?? null, paidAt: paid.paidAt, status: "paid" as const,
    completeness: paid.completeness, evidenceId: canonical([paid.paymentId, paid.eventId]),
  })) };
  const receiptRows = payments.map((payment, index) => {
    const decision = selectReferralPayment({ enrollment, canonicalPaymentId: payment.paymentId, history, now: (end + 120) * 1000 });
    if (decision.status !== "eligible") {
      throw new Error("eligible_native_fixture_required");
    }
    const receipt: ReferralPaymentReceipt = { identity: referralPaymentIdentity({ enrollment, canonicalPaymentId: payment.paymentId }),
      enrollment: structuredClone(enrollment), canonicalPaymentId: payment.paymentId, decision, originalAward: decision.award,
      cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: true, rewardId: "reward_" + index,
      reversalStatus: "none", createdAt: start * 1000, updatedAt: end * 1000, version: 1 };
    return { canonicalPaymentId: payment.paymentId, receipt };
  });
  const purchased = grantRows({ id: "purchase", sourceKind: "purchase", sourceId: scope.purchaseId,
    workspaceId: scope.buyerWorkspaceId, amount: 500, quantity: 1 });
  const rebates = receiptRows.map(({ receipt }, index) => grantRows({ id: "rebate_" + index, sourceKind: "promotion",
    sourceId: receipt.rewardId!, workspaceId: enrollment.target.workspaceId, amount: 10, quantity: receipt.originalAward!.originalQuantity }));
  const grants = [purchased, ...rebates];
  const records: ReferralSandboxRecords = {
    users: [], workspaces: [], referralCodes: [], registrations: [], enrollments: [], revisions: [], pins: [], requests: [], receipts: [],
    purchases: [{ id: scope.purchaseId, actorId: scope.buyerUserId, workspaceId: scope.buyerWorkspaceId,
      productId: scope.productRef.id, productRevision: scope.productRef.revision,
      bindingSnapshot: { productId: scope.productId, priceId: scope.priceId }, customerId: scope.customerId,
      subscriptionId: scope.subscriptionId, subscriptionItemId: scope.subscriptionItemId, checkoutSessionId: scope.checkoutSessionId }],
    histories: [{ stage: "complete", cursor: null, reviewReason: null, customerIndex: 1, customerIds: [scope.customerId], completeThrough: end * 1000 }],
    snapshots: payments.map((snapshot) => ({ paymentId: snapshot.paymentId, snapshot })), referralPayments: receiptRows,
    paymentFacts: payments.map((payment, index) => {
      const line = index === 0 ? provider.origin.lines[0] : provider.lines[0];
      return { status: "paid", purchaseId: scope.purchaseId, accountId: scope.accountId, providerMode: "test", eventId: payment.eventId,
        processedAt: 1, objectId: line.id, coverageKey: JSON.stringify([payment.invoiceId, line.id]), coverageStart: line.period.start * 1000,
        coverageEnd: line.period.end * 1000, anchor: start * 1000, fact: { invoiceId: payment.invoiceId } };
    }),
    rewards: receiptRows.map(({ receipt }, index) => ({ rewardId: receipt.rewardId, claimId: "claim_" + index, status: "succeeded",
      sourceId: receipt.canonicalPaymentId, sourceKind: "payment", quantity: receipt.originalAward!.originalQuantity, workspaceId: enrollment.target.workspaceId })),
    claims: receiptRows.map(({ receipt }, index) => ({ claimId: "claim_" + index, sourceId: receipt.canonicalPaymentId,
      actorUserId: scope.buyerUserId, campaignRevision: enrollment.campaignRevision, campaignId: enrollment.campaignId })),
    grants: grants.map((row) => row.grant), sources: grants.map((row) => row.source), fulfillments: grants.map((row) => row.fulfillment),
    buckets: grants.map((row) => row.bucket), ledger: grants.map((row) => row.ledger), events: grants.map((row) => row.event),
  };
  const evidence: ReferralSandboxEvidence = { scope: { runId: scope.runId, accountId: scope.accountId, mode: "test", purchaseId: scope.purchaseId,
    canonicalPaymentId: payments[0].paymentId, originalEventId: payments[0].eventId, buyerUserId: scope.buyerUserId, buyerWorkspaceId: scope.buyerWorkspaceId,
    referrerUserId: "referrer", referrerWorkspaceId: enrollment.target.workspaceId, enrollmentId: enrollment.enrollmentId,
    campaignId: enrollment.campaignId, campaignRevision: enrollment.campaignRevision, ruleKey: enrollment.ruleKey }, records };
  return { scope, provider, evidence };
}

// Fake HTTP obeys the SDK's indexed expand query; unrequested identity stays a string.
function invoiceReply({ invoice, expanded }: { invoice: Stripe.Invoice; expanded: boolean }): Stripe.Invoice {
  const reply = structuredClone(invoice);
  if (!expanded) {
    reply.discounts = reply.discounts.map((discount) => typeof discount === "string" ? discount : discount.id);
  }
  reply.lines.data = reply.lines.data.map((line) => lineReply({ line, expand: [] }));
  return reply;
}

function lineReply({ line, expand }: { line: Stripe.InvoiceLineItem; expand: string[] }): Stripe.InvoiceLineItem {
  const reply = structuredClone(line);
  if (!expand.includes("data.discounts")) {
    reply.discounts = reply.discounts.map((discount) => typeof discount === "string" ? discount : discount.id);
  }
  if (!expand.includes("data.discount_amounts.discount")) {
    reply.discount_amounts = reply.discount_amounts?.map((amount) => ({ ...amount,
      discount: typeof amount.discount === "string" ? amount.discount : amount.discount.id })) ?? null;
  }
  return reply;
}

function attachmentClock({ template, target, name, pending, nowSeconds }: {
  template: Stripe.TestHelpers.TestClock; target: number; name: string | null; pending: boolean; nowSeconds: number;
}): Stripe.TestHelpers.TestClock {
  return { ...template, name, frozen_time: pending ? nowSeconds : target, status: pending ? "advancing" : "ready",
    status_details: pending ? { advancing: { target_frozen_time: target } } : {} };
}

function grantRows({ id, sourceKind, sourceId, workspaceId, amount, quantity }: {
  id: string; sourceKind: "purchase" | "promotion"; sourceId: string; workspaceId: string; amount: number; quantity: number;
}) {
  const grant: ReferralSandboxRow = { grantId: id, sourceKind, sourceId, workspaceId, sourceRecordId: id, sourceKey: id,
    amount: amount * quantity, kind: "credit" };
  return { grant, source: { sourceRecordId: id, sourceKind, sourceId, workspaceId },
    fulfillment: { grantId: id, status: "succeeded", sourceId, effectSnapshot: { key: id, sourceId, quantity,
      effect: { kind: "credit_grant", amount, schedule: { kind: "payment_once" } } } },
    bucket: { bucketId: id, grantId: id, workspaceId, available: amount * quantity, held: 0, consumed: 0, expired: 0, reversed: 0 },
    ledger: { bucketId: id, eventId: id, workspaceId, availableDelta: amount * quantity, heldDelta: 0, consumedDelta: 0, expiredDelta: 0, reversedDelta: 0 },
    event: { eventId: id, workspaceId } };
}
