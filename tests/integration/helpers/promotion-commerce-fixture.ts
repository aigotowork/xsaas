/** @aiPurpose Synthetic Stripe HTTP only; all consumers retain the installed SDK and real internal services. */
import type { ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { anchoredBoundary } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";

const COMBINED_SCOPE: ProviderScope = { provider: "stripe", accountId: "acct_pb_combined", mode: "test" };
export const COMBINED_PRODUCT_ID = "prod_pb_combined";
export const COMBINED_PRICE_ID = "price_pb_combined";
export const COMBINED_DISCOUNT_BASIS_POINTS = 3000;

export interface LegacyPriceFixture {
  priceId: string;
  productId: string;
  currency: string;
}

interface LegacyInvoiceFixture {
  invoiceId: string;
  paymentIntentId: string;
  chargeId: string;
  subscriptionId: string;
  paidAt: number;
  lines: { product: LegacyPriceFixture; grossMinor: number }[];
}

interface NativeRenewalFixture {
  invoiceId: string;
  cycle: 1 | 2;
  paidAt: number | null;
}

/** @aiPurpose Model external replies without replacing an internal service. @aiUsage Install fetch before first lazy Stripe client access; reuse a forwarding fetch across test cases. */
export function createCommerceStripeTransport({ product, paidAt, nativeRenewals = false }: {
  product: ProductDefinition; paidAt: number; nativeRenewals?: boolean;
}) {
  const suffix = crypto.randomUUID();
  const scope: ProviderScope = { ...COMBINED_SCOPE, accountId: `acct_pb_${suffix}` };
  const customerId = `cus_pb_${suffix}`;
  const coupons = new Map<string, Record<string, unknown>>();
  const codes = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const historySessions: Record<string, unknown>[] = [];
  const requests: TransportRequest[] = [];
  const legacyInvoices = new Map<string, StoredLegacyInvoice>();
  const legacyPrices = new Map<string, LegacyPriceFixture>();
  const renewalInvoices = new Map<string, NativeRenewalFixture>();
  const grossMinor = product.price.amountMinor;
  const discountMinor = Math.floor(grossMinor * COMBINED_DISCOUNT_BASIS_POINTS / 10_000);
  const cashMinor = grossMinor - discountMinor;
  const state = { loseCouponReply: true, loseCheckoutReply: true, refundedMinor: 0, unknownCash: false };
  const refunds: Record<string, unknown>[] = [];
  let checkout: Record<string, unknown> | undefined;
  let checkoutLine: Record<string, unknown> | undefined;

  function discount() {
    const code = [...codes.values()][0];
    const coupon = [...coupons.values()][0];
    return { id: "di_pb_combined", object: "discount", source: { type: "coupon", coupon: coupon?.id }, promotion_code: code?.id };
  }

  function invoice() {
    return { id: "in_pb_combined", object: "invoice", livemode: false, customer: checkout?.customer,
      parent: { subscription_details: { subscription: "sub_pb_combined" } }, status: "paid",
      created: Math.floor(paidAt / 1000), currency: product.price.currency,
      status_transitions: { paid_at: Math.floor(paidAt / 1000) }, amount_paid: cashMinor, total: cashMinor,
      starting_balance: 0, pre_payment_credit_notes_amount: 0, post_payment_credit_notes_amount: 0,
      amount_shipping: 0, discounts: [discount()], total_discount_amounts: [{ discount: discount().id, amount: discountMinor }], total_taxes: [] };
  }

  function line() {
    return { id: "il_pb_combined", object: "line_item", currency: product.price.currency,
      quantity: 1, quantity_decimal: null, amount: cashMinor, subtotal: grossMinor,
      pricing: { price_details: { price: COMBINED_PRICE_ID, product: COMBINED_PRODUCT_ID } },
      parent: { subscription_item_details: { subscription: "sub_pb_combined", subscription_item: "si_pb_combined", proration: false } },
      period: { start: Math.floor(paidAt / 1000), end: nativeRenewals
        ? Math.floor(anchoredBoundary({ anchor: paidAt, offset: 1, interval: "month" }) / 1000)
        : Math.floor(paidAt / 1000) + 28 * 86_400 },
      discount_amounts: [{ discount: discount(), amount: discountMinor }], taxes: [], pretax_credit_amounts: [] };
  }

  function charge() {
    return { id: "ch_pb_combined", object: "charge", paid: true, status: "succeeded", livemode: false,
      customer: checkout?.customer, currency: product.price.currency, payment_intent: "pi_pb_combined",
      amount: cashMinor, amount_captured: cashMinor, amount_refunded: state.refundedMinor, disputed: false };
  }

  function addLegacyInvoice(input: LegacyInvoiceFixture) {
    if (legacyInvoices.has(input.invoiceId) || input.lines.length === 0 || !Number.isSafeInteger(input.paidAt)) {
      throw new Error("invalid_synthetic_legacy_invoice");
    }
    const currency = input.lines[0].product.currency;
    const totalMinor = input.lines.reduce((total, item) => total + item.grossMinor, 0);
    if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0 || input.lines.some((item) => item.product.currency !== currency
      || !Number.isSafeInteger(item.grossMinor) || item.grossMinor <= 0)) {
      throw new Error("invalid_synthetic_legacy_invoice_amount");
    }
    legacyInvoices.set(input.invoiceId, { ...input, created: Math.floor(input.paidAt / 1000), currency, customerId, totalMinor });
    for (const item of input.lines) {
      legacyPrices.set(item.product.priceId, item.product);
    }
  }

  function addNativeRenewal(input: NativeRenewalFixture) {
    const start = anchoredBoundary({ anchor: paidAt, offset: input.cycle, interval: "month" });
    if (!nativeRenewals || !checkout || renewalInvoices.has(input.invoiceId) || input.invoiceId === "in_pb_combined"
      || renewalInvoices.size >= 2 || [...renewalInvoices.values()].some((record) => record.cycle === input.cycle)
      || (input.paidAt !== null && (!Number.isSafeInteger(input.paidAt) || input.paidAt < start || input.paidAt % 1000 !== 0))) {
      throw new Error("invalid_synthetic_native_renewal");
    }
    renewalInvoices.set(input.invoiceId, { ...input });
  }

  function settleNativeRenewal({ invoiceId, settledAt }: { invoiceId: string; settledAt: number }) {
    const record = renewalInvoices.get(invoiceId);
    if (!record || record.paidAt !== null || !Number.isSafeInteger(settledAt) || settledAt % 1000 !== 0
      || settledAt < anchoredBoundary({ anchor: paidAt, offset: record.cycle, interval: "month" })) {
      throw new Error("invalid_synthetic_native_settlement");
    }
    record.paidAt = settledAt;
  }

  function renewalInvoice(record: NativeRenewalFixture) {
    return { id: record.invoiceId, object: "invoice", livemode: false, customer: checkout?.customer,
      parent: { subscription_details: { subscription: "sub_pb_combined" } }, status: record.paidAt === null ? "open" : "paid",
      created: Math.floor(anchoredBoundary({ anchor: paidAt, offset: record.cycle, interval: "month" }) / 1000),
      currency: product.price.currency, status_transitions: { paid_at: record.paidAt === null ? null : Math.floor(record.paidAt / 1000) },
      amount_paid: record.paidAt === null ? 0 : grossMinor, total: grossMinor,
      starting_balance: 0, pre_payment_credit_notes_amount: 0, post_payment_credit_notes_amount: 0,
      amount_shipping: 0, discounts: [], total_discount_amounts: [], total_taxes: [] };
  }

  function renewalCharge(record: NativeRenewalFixture) {
    return { id: `ch_${record.invoiceId}`, object: "charge", paid: true, status: "succeeded", livemode: false,
      customer: checkout?.customer, currency: product.price.currency, payment_intent: `pi_${record.invoiceId}`,
      amount: grossMinor, amount_captured: grossMinor, amount_refunded: 0, disputed: false };
  }

  // No request ever falls through to the network, including unexpected non-Stripe traffic.
  const transport: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== "https://api.stripe.com") {
      throw new Error(`unexpected_fixture_origin:${url.origin}`);
    }
    const body = await request.text();
    const form = new URLSearchParams(body);
    requests.push({ method: request.method, path: url.pathname, query: url.search, body, key: request.headers.get("idempotency-key") });
    const inputToProvider = { method: request.method, path: url.pathname, url, form, key: request.headers.get("idempotency-key") };
    const result = resourceResponse(inputToProvider) ?? checkoutResponse(inputToProvider)
      ?? invoiceResponse(inputToProvider) ?? invoicePaymentResponse(inputToProvider)
      ?? paymentObjectResponse(inputToProvider) ?? refundResponse(inputToProvider);
    if (result) {
      return result;
    }
    if (request.method !== "GET") {
      throw new Error(`unhandled_stripe_fixture_method:${request.method}:${url.pathname}`);
    }
    throw new Error(`unhandled_stripe_fixture_request:${request.method}:${url.pathname}`);
  };

  function checkoutResponse({ method, path, url, form, key }: ProviderRequest): Response | null {
    if (method === "POST" && path === "/v1/checkout/sessions") {
      if (!key) {
        throw new Error("checkout_provider_key_missing");
      }
      checkout = sessions.get(key);
      if (!checkout) {
        const created = originalCheckoutResponse(form);
        checkout = created.session;
        checkoutLine = created.line;
      }
      sessions.set(key, checkout);
      if (state.loseCheckoutReply) {
        state.loseCheckoutReply = false;
        return lostReply();
      }
      return json(checkout);
    }
    if (method !== "GET") {
      return null;
    }
    if (path === "/v1/checkout/sessions") {
      const candidates = [...(checkout ? [checkout] : []), ...historySessions].filter((session) =>
        (!url.searchParams.get("customer") || url.searchParams.get("customer") === session.customer)
        && (!url.searchParams.get("subscription") || url.searchParams.get("subscription") === session.subscription)
        && (!url.searchParams.get("payment_intent") || url.searchParams.get("payment_intent") === session.payment_intent)
        && (!url.searchParams.has("created[lte]") || Number(session.created) <= Number(url.searchParams.get("created[lte]"))))
        .sort((left, right) => Number(right.created) - Number(left.created) || String(right.id).localeCompare(String(left.id)));
      const cursor = url.searchParams.get("starting_after");
      const start = cursor ? candidates.findIndex((session) => session.id === cursor) + 1 : 0;
      if (cursor && start === 0) {
        throw new Error("unknown_synthetic_session_cursor");
      }
      const limit = Number(url.searchParams.get("limit") ?? 10);
      return json({ ...list(candidates.slice(start, start + limit)), has_more: start + limit < candidates.length });
    }
    if (path === "/v1/checkout/sessions/cs_pb_combined/line_items") {
      return checkout && checkoutLine ? json(list([checkoutLine])) : missing();
    }
    if (path === "/v1/checkout/sessions/cs_pb_combined") {
      return checkout ? json(checkout) : missing();
    }
    return null;
  }

  function originalCheckoutResponse(form: URLSearchParams) {
    const field = required(form);
    const priceId = form.get("line_items[0][price]");
    const quantity = nullableNumber(form.get("line_items[0][quantity]"));
    const knownPrice = priceId === COMBINED_PRICE_ID;
    const promotionCodeId = form.get("discounts[0][promotion_code]");
    const couponId = form.get("discounts[0][coupon]");
    const session = { id: "cs_pb_combined", object: "checkout.session", livemode: false,
      mode: form.get("mode"), status: "complete", payment_status: "paid", customer: field("customer"),
      client_reference_id: field("client_reference_id"), subscription: "sub_pb_combined", invoice: "in_pb_combined",
      integration_identifier: form.get("integration_identifier"), ui_mode: form.get("ui_mode"),
      success_url: form.get("success_url"), cancel_url: form.get("cancel_url"), currency: knownPrice ? product.price.currency : null,
      expires_at: nullableNumber(form.get("expires_at")), discounts: couponId || promotionCodeId ? [{ coupon: couponId, promotion_code: promotionCodeId }] : [],
      recovered_from: null, payment_link: null,
      created: Math.floor(paidAt / 1000) - 7200, url: "https://checkout.example.invalid/pb-combined" };
    const line = { id: "li_pb_combined", object: "item", quantity, currency: knownPrice ? product.price.currency : null,
      price: knownPrice ? { id: priceId, object: "price", product: COMBINED_PRODUCT_ID, livemode: false,
        currency: product.price.currency, unit_amount: product.price.amountMinor,
        type: product.price.interval ? "recurring" : "one_time",
        recurring: product.price.interval ? { interval: product.price.interval, interval_count: 1 } : null } : null };
    return { session, line };
  }

  function invoiceResponse({ method, path, url }: ProviderRequest): Response | null {
    if (method !== "GET") {
      return null;
    }
    if (path === "/v1/invoices") {
      const customer = url.searchParams.get("customer");
      const createdThrough = url.searchParams.get("created[lte]");
      const candidates = [
        ...(checkout ? [{ id: "in_pb_combined", created: Math.floor(paidAt / 1000), customerId: String(checkout.customer), status: "paid" }] : []),
        ...[...legacyInvoices.values()].map((record) => ({ id: record.invoiceId, created: record.created, customerId: record.customerId, status: "paid" })),
        ...[...renewalInvoices.values()].map((record) => {
          const invoice = renewalInvoice(record);
          return { id: invoice.id, created: invoice.created, customerId, status: invoice.status };
        }),
      ].filter((item) => (!customer || item.customerId === customer)
        && (createdThrough === null || item.created <= Number(createdThrough)))
        .sort((left, right) => right.created - left.created || right.id.localeCompare(left.id));
      return json(list(candidates.map(({ id, created, customerId, status }) => ({ id, object: "invoice", created, customer: customerId, status }))));
    }
    if (!path.startsWith("/v1/invoices/")) {
      return null;
    }
    const [invoicePathId, suffix] = path.slice("/v1/invoices/".length).split("/");
    if (suffix === "lines") {
      return json(list(linesFor({ invoiceId: invoicePathId })));
    }
    if (suffix) {
      return null;
    }
    if (invoicePathId === "in_pb_combined") {
      return checkout ? json(invoice()) : missing();
    }
    const renewal = renewalInvoices.get(decodeURIComponent(invoicePathId));
    if (renewal) {
      return json(renewalInvoice(renewal));
    }
    const record = legacyInvoices.get(decodeURIComponent(invoicePathId));
    return record ? json(legacyInvoice(record)) : missing();
  }

  function invoicePaymentResponse({ method, path, url }: ProviderRequest): Response | null {
    if (method !== "GET" || path !== "/v1/invoice_payments") {
      return null;
    }
    const invoiceFilter = url.searchParams.get("invoice");
    const intentFilter = url.searchParams.get("payment[payment_intent]");
    const payments = [
      ...(checkout ? [{ id: "inpay_pb_combined", object: "invoice_payment", invoice: "in_pb_combined", livemode: false,
        currency: product.price.currency, status: "paid", amount_paid: cashMinor, payment: { type: "payment_intent", payment_intent: "pi_pb_combined" } }] : []),
      ...[...legacyInvoices.values()].map((record) => ({ id: `inpay_${record.invoiceId}`, object: "invoice_payment", invoice: record.invoiceId,
        livemode: false, currency: record.currency, status: "paid", amount_paid: record.totalMinor,
        payment: { type: "payment_intent", payment_intent: record.paymentIntentId } })),
      ...[...renewalInvoices.values()].filter((record) => record.paidAt !== null).map((record) => ({
        id: `inpay_${record.invoiceId}`, object: "invoice_payment", invoice: record.invoiceId, livemode: false,
        currency: product.price.currency, status: "paid", amount_paid: grossMinor,
        payment: { type: "payment_intent", payment_intent: `pi_${record.invoiceId}` },
      })),
    ].filter((payment) => (!invoiceFilter || payment.invoice === invoiceFilter)
      && (!intentFilter || payment.payment.payment_intent === intentFilter));
    return json(list(payments));
  }

  function paymentObjectResponse({ method, path }: ProviderRequest): Response | null {
    if (method !== "GET") {
      return null;
    }
    if (path.startsWith("/v1/payment_intents/")) {
      const intentId = decodeURIComponent(path.slice("/v1/payment_intents/".length));
      if (intentId === "pi_pb_combined") {
        return json({ id: intentId, object: "payment_intent", status: "succeeded", latest_charge: state.unknownCash ? null : charge() });
      }
      const renewal = [...renewalInvoices.values()].find((record) => `pi_${record.invoiceId}` === intentId);
      if (renewal) {
        return json({ id: intentId, object: "payment_intent", status: renewal.paidAt === null ? "requires_payment_method" : "succeeded",
          latest_charge: renewal.paidAt === null ? null : renewalCharge(renewal) });
      }
      const record = [...legacyInvoices.values()].find((item) => item.paymentIntentId === intentId);
      return record ? json({ id: intentId, object: "payment_intent", status: "succeeded", latest_charge: legacyCharge(record) }) : missing();
    }
    if (path.startsWith("/v1/charges/")) {
      const chargeId = decodeURIComponent(path.slice("/v1/charges/".length));
      if (chargeId === "ch_pb_combined") {
        return json(charge());
      }
      const renewal = [...renewalInvoices.values()].find((record) => `ch_${record.invoiceId}` === chargeId && record.paidAt !== null);
      if (renewal) {
        return json(renewalCharge(renewal));
      }
      const record = [...legacyInvoices.values()].find((item) => item.chargeId === chargeId);
      return record ? json(legacyCharge(record)) : missing();
    }
    return null;
  }

  function refundResponse({ method, path, url }: ProviderRequest): Response | null {
    if (method === "GET" && path === "/v1/refunds") {
      return json(list(url.searchParams.get("charge") === "ch_pb_combined" ? refunds : []));
    }
    return null;
  }

  function resourceResponse({ method, path, url, form }: ProviderRequest): Response | null {
    const field = required(form);
    if (method === "GET" && path.startsWith("/v1/prices/")) {
      const priceId = decodeURIComponent(path.slice("/v1/prices/".length));
      const price = legacyPrices.get(priceId);
      return price ? json({ id: priceId, object: "price", product: price.productId, currency: price.currency,
        livemode: false, active: true, unit_amount: null, billing_scheme: "per_unit", recurring: { interval: "month", interval_count: 1 } }) : missing();
    }
    if (method === "GET" && path === "/v1/account") {
      return json({ id: scope.accountId, object: "account" });
    }
    if (method === "GET" && path === "/v1/balance") {
      return json({ object: "balance", livemode: false });
    }
    if (method === "POST" && path === "/v1/coupons") {
      const id = field("id");
      const coupon = { id, object: "coupon", livemode: false, valid: true,
        percent_off: Number(field("percent_off")), amount_off: null, currency: null,
        duration: field("duration"), duration_in_months: null,
        applies_to: { products: form.getAll("applies_to[products][0]") },
        max_redemptions: nullableNumber(form.get("max_redemptions")), redeem_by: nullableNumber(form.get("redeem_by")), times_redeemed: 0,
        metadata: metadata(form) };
      coupons.set(id, coupon);
      if (state.loseCouponReply) {
        state.loseCouponReply = false;
        return lostReply();
      }
      return json(coupon);
    }
    if (method === "GET" && path.startsWith("/v1/coupons/")) {
      const coupon = coupons.get(decodeURIComponent(path.slice("/v1/coupons/".length)));
      return coupon ? json(coupon) : missing();
    }
    if (method === "POST" && path === "/v1/promotion_codes") {
      const code = { id: "promo_pb_combined", object: "promotion_code", livemode: false, active: true,
        code: field("code"), customer: form.get("customer"), customer_account: null,
        promotion: { type: "coupon", coupon: field("promotion[coupon]") },
        expires_at: nullableNumber(form.get("expires_at")), max_redemptions: nullableNumber(form.get("max_redemptions")), times_redeemed: 0,
        restrictions: { first_time_transaction: form.get("restrictions[first_time_transaction]") === "true",
          minimum_amount: nullableNumber(form.get("restrictions[minimum_amount]")), minimum_amount_currency: form.get("restrictions[minimum_amount_currency]") },
        metadata: metadata(form) };
      codes.set(String(code.id), code);
      return json(code);
    }
    if (method === "GET" && path === "/v1/promotion_codes") {
      return json(list([...codes.values()].filter((code) => code.code === url.searchParams.get("code"))));
    }
    if (method === "GET" && path.startsWith("/v1/promotion_codes/")) {
      const code = codes.get(decodeURIComponent(path.slice("/v1/promotion_codes/".length)));
      return code ? json(code) : missing();
    }
    return null;
  }

  function addHistorySession({ sessionId, createdAt }: { sessionId: string; createdAt: number }) {
    if (sessionId === checkout?.id || historySessions.some((session) => session.id === sessionId)
      || !Number.isSafeInteger(createdAt) || createdAt % 1000 !== 0) {
      throw new Error("invalid_synthetic_history_session");
    }
    // Expired subscription attempts extend history without adding a payment or claiming purchase ownership.
    historySessions.push({ id: sessionId, object: "checkout.session", livemode: false, customer: customerId,
      mode: "subscription", status: "expired", payment_status: "unpaid", invoice: null, subscription: null,
      payment_intent: null, client_reference_id: null, created: createdAt / 1000 });
  }

  function refundTo({ cumulativeMinor, occurredAt }: { cumulativeMinor: number; occurredAt: number }) {
    if (cumulativeMinor <= state.refundedMinor || cumulativeMinor > cashMinor) {
      throw new Error("invalid_synthetic_refund");
    }
    refunds.push({ id: `re_pb_combined_${refunds.length + 1}`, object: "refund", charge: "ch_pb_combined",
      currency: product.price.currency, status: "succeeded", amount: cumulativeMinor - state.refundedMinor, created: Math.floor(occurredAt / 1000) });
    state.refundedMinor = cumulativeMinor;
  }

  function linesFor({ invoiceId }: { invoiceId: string }) {
    if (invoiceId === "in_pb_combined") {
      return [line()];
    }
    const renewal = renewalInvoices.get(decodeURIComponent(invoiceId));
    if (renewal) {
      return [{ ...line(), id: `${invoiceId}_line`, amount: grossMinor, subtotal: grossMinor, discount_amounts: [],
        period: { start: Math.floor(anchoredBoundary({ anchor: paidAt, offset: renewal.cycle, interval: "month" }) / 1000),
          end: Math.floor(anchoredBoundary({ anchor: paidAt, offset: renewal.cycle + 1, interval: "month" }) / 1000) } }];
    }
    const record = legacyInvoices.get(decodeURIComponent(invoiceId));
    return record ? record.lines.map((item, index) => ({ id: `${record.invoiceId}_line_${index + 1}`, object: "line_item",
      currency: item.product.currency, quantity: 1, quantity_decimal: null, amount: item.grossMinor, subtotal: item.grossMinor,
      pricing: { price_details: { price: item.product.priceId, product: item.product.productId } },
      parent: { subscription_item_details: { subscription: record.subscriptionId, subscription_item: `${record.subscriptionId}_item_${index + 1}`, proration: false } },
      period: { start: record.created, end: record.created + 28 * 86_400 }, discount_amounts: [], taxes: [], pretax_credit_amounts: [] })) : [];
  }

  function legacyInvoice(record: StoredLegacyInvoice) {
    return { id: record.invoiceId, object: "invoice", livemode: false, customer: record.customerId,
      parent: { subscription_details: { subscription: record.subscriptionId } }, status: "paid", created: record.created,
      currency: record.currency, status_transitions: { paid_at: Math.floor(record.paidAt / 1000) }, amount_paid: record.totalMinor,
      total: record.totalMinor, starting_balance: 0, pre_payment_credit_notes_amount: 0, post_payment_credit_notes_amount: 0,
      amount_shipping: 0, discounts: [], total_discount_amounts: [], total_taxes: [] };
  }

  function legacyCharge(record: StoredLegacyInvoice) {
    return { id: record.chargeId, object: "charge", paid: true, status: "succeeded", livemode: false,
      customer: record.customerId, currency: record.currency, payment_intent: record.paymentIntentId,
      amount: record.totalMinor, amount_captured: record.totalMinor, amount_refunded: 0, disputed: false };
  }

  return { fetch: transport, requests, state, refundTo, addLegacyInvoice, addNativeRenewal, settleNativeRenewal, addHistorySession,
    grossMinor, discountMinor, cashMinor, scope, customerId };
}

function json(value: unknown) {
  return response({ value, status: 200 });
}

function response({ value, status }: { value: unknown; status: number }) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "stripe-should-retry": "false" } });
}

function list(data: unknown[]) {
  return { object: "list", data, has_more: false, url: "/v1/synthetic" };
}

function lostReply() {
  return response({ value: { error: { type: "api_error", message: "Synthetic reply lost after Stripe commit" } }, status: 500 });
}

function missing() {
  return response({ value: { error: { type: "invalid_request_error", code: "resource_missing", message: "Synthetic object absent" } }, status: 404 });
}

function required(form: URLSearchParams) {
  return function field(name: string) {
    const value = form.get(name);
    if (!value) {
      throw new Error(`synthetic_stripe_parameter_missing:${name}`);
    }
    return value;
  };
}

function nullableNumber(value: string | null) {
  return value === null ? null : Number(value);
}

function metadata(form: URLSearchParams) {
  const field = required(form);
  return { promotion_operation_id: field("metadata[promotion_operation_id]"), promotion_revision_id: field("metadata[promotion_revision_id]") };
}

interface TransportRequest {
  method: string;
  path: string;
  query: string;
  body: string;
  key: string | null;
}

interface ProviderRequest {
  method: string;
  path: string;
  url: URL;
  form: URLSearchParams;
  key: string | null;
}

interface StoredLegacyInvoice extends LegacyInvoiceFixture {
  created: number;
  currency: string;
  customerId: string;
  totalMinor: number;
}
