import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise the native Stripe adapter with real local admission, monetary receipts and fulfillment. */
/** @aiPurpose Exercise the native Stripe adapter with real local admission, monetary receipts and fulfillment. */
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { billingPaymentFactTable, billingPurchaseTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { commercePaymentSnapshotTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { getReadiness, startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { processPaymentFact, recoverPaidPurchases } from "@xsaas/saas-server/modules/billing/commerce/payments.ts";
import { createStripeCheckoutProvider, handleCommerceStripeEvent } from "@xsaas/saas-server/modules/billing/commerce/stripe.ts";
import type { StripeCommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { PaymentBinding, PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { featureOverrideChangeTable, featureOverrideTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";
import { updateFeatureOverride } from "@xsaas/app/config/features/store.ts";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { canonicalPaymentId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { createTrustedPaymentReader } from "@xsaas/saas-server/modules/billing/commerce/facts/reader.ts";
import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";

const NOW = Date.UTC(2026, 0, 31);
const NEXT = Date.UTC(2026, 1, 28);
const THIRD = Date.UTC(2026, 2, 31);

beforeEach(async () => {
  await getDB().batch([
    getDB().delete(featureOverrideChangeTable),
    getDB().delete(featureOverrideTable),
  ]);
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_fixture");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture");
  vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "true");
  vi.stubEnv("FEATURE_PROMOTION_ADMISSIONS_ENABLED", "false");
  vi.stubEnv("STRIPE_ACCOUNT_ID", "");
  vi.stubEnv("STRIPE_MODE", "test");
  vi.spyOn(Date, "now").mockReturnValue(NOW);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("verified Stripe adapter with real local persistence", () => {
  test("a durable checkout stop blocks new purchases while lost-response replay and settlement continue", async () => {
    const fixture = await context();
    fixture.state.loseResponse = true;
    await expect(startCheckout({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("lost response");
    await updateFeatureOverride({ key: "billingCheckout", value: false, expectedRevision: 0, reason: "Pause new sales", actorId: fixture.input.actorId });
    await expect(getReadiness({ productRef: fixture.input.productRef, runtime: fixture.runtime })).resolves.toMatchObject({ status: "blocked", code: "product_not_for_sale" });
    await expect(startCheckout({ ...fixture.input, requestKey: "another-checkout", runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
    expect(fixture.state.requests).toHaveLength(1);
    fixture.state.loseResponse = false;
    const replay = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    expect(fixture.state.requests).toHaveLength(2);
    expect(fixture.state.requests[0]).toEqual(fixture.state.requests[1]);
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: checkoutEvent(fixture), runtime: fixture.runtime });
    await expectObservedPayment({ fixture, purchaseId: replay.purchase.id });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toHaveLength(1);
    await expect(startCheckout({ ...fixture.input, runtime: fixture.runtime })).resolves.toMatchObject({ purchase: { id: replay.purchase.id }, payment: "paid" });
    expect(fixture.state.requests).toHaveLength(2);
  });

  test("a database enable overrides a disabled deployment default and inherit restores it", async () => {
    vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "false");
    const fixture = await context();
    await expect(startCheckout({ ...fixture.input, runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
    await updateFeatureOverride({ key: "billingCheckout", value: true, expectedRevision: 0, reason: "Resume sales", actorId: fixture.input.actorId });
    await expect(getReadiness({ productRef: fixture.input.productRef, runtime: fixture.runtime })).resolves.toMatchObject({ status: "ready" });
    await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    await updateFeatureOverride({ key: "billingCheckout", value: null, expectedRevision: 1, reason: "Follow deployment", actorId: fixture.input.actorId });
    await expect(startCheckout({ ...fixture.input, requestKey: "after-reset", runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
    expect(fixture.state.requests).toHaveLength(1);
  });

  test("response-loss retry keeps every provider parameter and idempotency key stable", async () => {
    const fixture = await context();
    fixture.state.loseResponse = true;
    await expect(startCheckout({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("lost response");
    fixture.state.loseResponse = false;
    await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    expect(fixture.state.requests).toHaveLength(2);
    expect(fixture.state.requests[0]).toEqual(fixture.state.requests[1]);
  });

  test("a paid webhook before session linkage survives a lost checkout response", async () => {
    const fixture = await context();
    fixture.state.beforeResponse = async () => handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: checkoutEvent(fixture), runtime: fixture.runtime });
    fixture.state.loseResponse = true;
    await expect(startCheckout({ ...fixture.input, runtime: fixture.runtime })).rejects.toThrow("lost response");
    const replay = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    expect(replay.payment).toBe("paid");
    await expectObservedPayment({ fixture, purchaseId: replay.purchase.id });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toHaveLength(1);
    expect(fixture.state.requests).toHaveLength(1);
  });

  test("provider quantity drift refuses grants", async () => {
    const fixture = await context();
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    fixture.state.quantity = 2;
    await expect(handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: checkoutEvent(fixture), runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_provider_object_mismatch" });
    await expect(fixture.reader.getPayment({ paymentId: fixture.paymentId() })).resolves.toMatchObject({
      purchaseId: checkout.purchase.id, cashPaidMinor: 200, completeness: "review", reviewReasons: ["native_product_allocation_unproven"],
    });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items).toHaveLength(0);
  });

  test.each([false, true])("unpaid signed checkout replay stays pending after provider state changes (recurring=%s)", async (recurring) => {
    const fixture = await context(recurring);
    fixture.state.paymentStatus = "unpaid";
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    const pending = checkoutEvent(fixture);
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: pending, runtime: fixture.runtime });
    fixture.state.paymentStatus = "paid";
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: pending, runtime: fixture.runtime });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(0);
    await expect(fixture.reader.getPayment({ paymentId: fixture.paymentId(recurring ? "in_original" : undefined) })).resolves.toMatchObject({ state: "pending", cashPaidMinor: 0 });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: { ...checkoutEvent(fixture), id: `${pending.id}_paid`, type: "checkout.session.async_payment_succeeded" }, runtime: fixture.runtime });
    await expectObservedPayment({ fixture, purchaseId: checkout.purchase.id, invoiceId: recurring ? "in_original" : undefined });
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(1);
  });

  test("renewal invoice uses its own lines and the original checkout invoice anniversary", async () => {
    const fixture = await context(true);
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    const event: Stripe.InvoicePaidEvent = { ...eventMetadata({ fixture, id: `evt_${crypto.randomUUID()}`, created: NEXT }),
      type: "invoice.paid", data: { object: fixture.invoice("in_renewal") } };
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event, runtime: { ...fixture.runtime, now: NEXT } });
    const receipts = await createTestBillingContext(fixture.runtime).db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, checkout.purchase.id));
    expect(receipts[0].fact).toMatchObject({ anchor: NOW, invoiceId: "in_renewal", coverageStart: NEXT, quantity: 1 });
    expect(fixture.stripe.invoices.retrieve).toHaveBeenCalledWith("in_original");
    await expectObservedPayment({ fixture, purchaseId: checkout.purchase.id, invoiceId: "in_renewal" });
  });

  test.each([
    { type: "invoice.payment_failed", state: "failed" },
    { type: "invoice.payment_action_required", state: "pending" },
  ] as const)("$type occupies no coverage or grant before the same third invoice recovers", async ({ type, state }) => {
    const fixture = await context(true);
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: checkoutEvent(fixture), runtime: fixture.runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: { ...eventMetadata({ fixture, id: `evt_second_${fixture.sessionId}`, created: NEXT }),
      type: "invoice.paid", data: { object: fixture.invoice("in_renewal") } }, runtime: { ...fixture.runtime, now: NEXT } });
    fixture.state.unpaidInvoices.add("in_third");
    const failure: Stripe.InvoicePaymentFailedEvent | Stripe.InvoicePaymentActionRequiredEvent = {
      ...eventMetadata({ fixture, id: `evt_attempt_${fixture.sessionId}`, created: THIRD }),
      type, data: { object: fixture.invoice("in_third") },
    };
    const runtime = { ...fixture.runtime, now: THIRD + 1000 };
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: failure, runtime: runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: failure, runtime: runtime });
    const paymentId = fixture.paymentId("in_third");
    await expect(fixture.reader.getPayment({ paymentId })).resolves.toMatchObject({ state, paidAt: null,
      invoiceId: "in_third", customerId: fixture.customerId, subscriptionId: "sub_fixture", purchaseId: checkout.purchase.id,
      cashPaidMinor: 0, eligibleCashMinor: null });
    const db = createTestBillingContext(runtime).db;
    const beforeFacts = await db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, checkout.purchase.id));
    expect(beforeFacts).toHaveLength(2);
    expect(beforeFacts.every((row) => row.fact.invoiceId !== "in_third")).toBe(true);
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(2);
    const beforeBuckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(beforeBuckets.reduce((sum, bucket) => sum + bucket.available, 0)).toBe(20);

    fixture.state.unpaidInvoices.delete("in_third");
    fixture.state.paidTimes.set("in_third", THIRD + 2000);
    const paid: Stripe.InvoicePaidEvent = { ...eventMetadata({ fixture, id: `evt_recovered_${fixture.sessionId}`, created: THIRD + 2000 }),
      type: "invoice.paid", data: { object: fixture.invoice("in_third") } };
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: paid, runtime: { ...runtime, now: THIRD + 2000 } });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: paid, runtime: { ...runtime, now: THIRD + 3000 } });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: { ...failure, id: `evt_late_attempt_${fixture.sessionId}` }, runtime: { ...runtime, now: THIRD + 4000 } });
    await expect(fixture.reader.getPayment({ paymentId })).resolves.toMatchObject({ state: "paid", paidAt: THIRD + 2000,
      invoiceId: "in_third", customerId: fixture.customerId, subscriptionId: "sub_fixture", purchaseId: checkout.purchase.id,
      checkoutSessionId: null, completeness: "complete", reviewReasons: [], eligibleCashMinor: 200 });
    const afterFacts = await db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, checkout.purchase.id));
    expect(afterFacts).toHaveLength(3);
    expect(afterFacts.filter((row) => row.fact.invoiceId === "in_third")).toMatchObject([{ fact: {
      status: "paid", customerId: fixture.customerId, subscriptionId: "sub_fixture", coverageStart: THIRD,
    } }]);
    await expect(recoverPaidPurchases({ target: fixture.input.target, runtime: runtime })).resolves.toBe(0);
    await expect(recoverPaidPurchases({ target: fixture.input.target, runtime: runtime })).resolves.toBe(0);
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toHaveLength(3);
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items.reduce((sum, bucket) => sum + bucket.available, 0)).toBe(30);
    expect(await db.select().from(billingPurchaseTable).where(eq(billingPurchaseTable.id, checkout.purchase.id)).get()).toMatchObject({
      status: "paid", customerId: fixture.customerId, subscriptionId: "sub_fixture", checkoutSessionId: fixture.sessionId,
    });
    const observations = await db.select().from(commercePaymentSnapshotTable).where(eq(commercePaymentSnapshotTable.paymentId, paymentId));
    expect(observations).toHaveLength(3);
    expect(observations.filter((row) => row.eventId !== paid.id).map((row) => row.snapshot)).toMatchObject([
      { state, paidAt: null, eligibleCashMinor: null }, { state, paidAt: null, eligibleCashMinor: null },
    ]);
  });

  test("renewal refund selects original invoice coverage and preserves unrelated grants", async () => {
    const fixture = await context(true);
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    const first = payment({ fixture, checkout, invoiceId: "in_original", start: NOW, end: NEXT });
    const second = payment({ fixture, checkout, invoiceId: "in_renewal", start: NEXT, end: Date.UTC(2026, 2, 31) });
    await processPaymentFact({ fact: first, runtime: fixture.runtime });
    fixture.runtime.now = NEXT;
    await processPaymentFact({ fact: second, runtime: fixture.runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: refundEvent({ fixture }), runtime: fixture.runtime });
    const buckets = (await fixture.ledger.listBuckets({ target: fixture.input.target })).items;
    expect(buckets.find((bucket) => bucket.startsAt === NOW)).toMatchObject({ revoked: false, available: 10 });
    expect(buckets.find((bucket) => bucket.startsAt === NEXT)).toMatchObject({ revoked: true, reversed: 10 });
    // Monetary provenance and intent reads are distinct; native reversal must add no fallback scan.
    expect(fixture.stripe.checkout.sessions.list.mock.calls).toEqual([
      [{ subscription: "sub_fixture", limit: 100 }],
      [{ payment_intent: "pi_renewal", limit: 100 }],
    ]);
    await expectObservedPayment({ fixture, purchaseId: checkout.purchase.id, invoiceId: "in_renewal", refundedMinor: 200 });
  });

  test("partial refunds retain grants and persist explicit review facts", async () => {
    const fixture = await context(true);
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    await processPaymentFact({ fact: payment({ fixture, checkout, invoiceId: "in_renewal", start: NOW, end: NEXT }), runtime: fixture.runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: refundEvent({ fixture, amount: 100 }), runtime: fixture.runtime });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0]).toMatchObject({ revoked: false, available: 10 });
    const facts = await createTestBillingContext(fixture.runtime).db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, checkout.purchase.id));
    expect(facts.find((fact) => fact.status === "refunded")?.fact.reversal).toEqual({ amountMinor: 100, totalMinor: 200, requiresReview: true });
    await expectObservedPayment({ fixture, purchaseId: checkout.purchase.id, invoiceId: "in_renewal", refundedMinor: 100 });
  });

  test("an owned reversal preceding its paid receipt retries and later reverses that coverage", async () => {
    const fixture = await context(true);
    const checkout = await startCheckout({ ...fixture.input, runtime: fixture.runtime });
    const event = refundEvent({ fixture });
    await expect(handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event, runtime: fixture.runtime })).rejects.toMatchObject({ code: "billing_purchase_not_found" });
    await expectObservedPayment({ fixture, purchaseId: checkout.purchase.id, invoiceId: "in_renewal", refundedMinor: 200 });
    await processPaymentFact({ fact: payment({ fixture, checkout, invoiceId: "in_renewal", start: NOW, end: NEXT }), runtime: fixture.runtime });
    await handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event, runtime: fixture.runtime });
    expect((await fixture.ledger.listBuckets({ target: fixture.input.target })).items[0]).toMatchObject({ revoked: true, reversed: 10, available: 0 });
  });

  test("a reversal outside native purchases retains observed money without granting", async () => {
    const fixture = await context(true);
    await expect(handleCommerceStripeEvent({ stripe: fixture.stripe as unknown as Stripe, scope: fixture.scope, event: refundEvent({ fixture }), runtime: fixture.runtime })).resolves.toBeUndefined();
    expect(await fixture.ledger.getBalanceSummary({ target: fixture.input.target })).toEqual([]);
    expect((await fixture.ledger.listGrants({ target: fixture.input.target })).items).toEqual([]);
    await expect(fixture.reader.getPayment({ paymentId: fixture.paymentId("in_renewal") })).resolves.toMatchObject({
      ...fixture.scope, source: "legacy_subscription", target: fixture.input.target, buyerId: fixture.input.actorId,
      purchaseId: null, customerId: fixture.customerId, invoiceId: "in_renewal", state: "paid", paidAt: NEXT,
      grossMinor: 200, totalMinor: 200, cashPaidMinor: 200, refundedMinor: 200, refundAllocation: "full",
      eligibleCashMinor: null, completeness: "review", reviewReasons: ["legacy_product_mapping_unknown"],
    });
  });
});

async function context(recurring = false) {
  const scope = { provider: "stripe", accountId: `acct_${crypto.randomUUID()}`, mode: "test" } as const;
  const db = getDB();
  const actor = await db.insert(userTable).values({ role: ROLES_ENUM.ADMIN, emailVerified: true, emailVerifiedAt: new Date(NOW) }).returning({ id: userTable.id }).get();
  const customerId = `cus_${crypto.randomUUID()}`;
  const workspace = await db.insert(teamTable).values({ name: "Stripe adapter fixture", slug: crypto.randomUUID(),
    personalOwnerId: actor.id, stripeCustomerId: customerId }).returning({ id: teamTable.id }).get();
  const productRef = { id: "product", revision: 1 };
  const wallet = { id: "credit", revision: 1 };
  const packageRef = { id: "package", revision: 1 };
  const price = { amountMinor: 200, currency: "usd", ...(recurring ? { interval: "month" as const } : {}) };
  const document: CatalogDocument = { schemaVersion: 1, entitlements: [], wallets: [{ ...wallet, name: "Credit", kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "credit", maximum: 10000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...packageRef, name: "Credits", kind: "package", effects: [{ id: "credits", kind: "credit_grant", wallet, amount: 10, schedule: recurring ? { kind: "recurring", interval: "month", anchor: "subscription_start" } : { kind: "payment_once" }, eligibility: "paid_coverage", expiry: { kind: "never" } }] }],
    products: [{ ...productRef, name: "Product", kind: recurring ? "subscription" : "one_time", price, packages: [packageRef], meters: [], maximumQuantity: 5 }], meters: [], sales: [{ id: "product", product: productRef }] };
  const binding: PaymentBinding = { ...scope, productRef, productId: "prod_fixture", priceId: "price_fixture", verifiedPrice: price };
  const runtimeInput = { database: env.D1_DB, registry: createCatalogRegistry(document), bindings: [binding], now: NOW };
  const input = { target: { workspaceId: workspace.id }, productRef, quantity: 1, actorId: actor.id, requestKey: "checkout", returnUrl: "https://app.example/billing" };
  const state = { loseResponse: false, quantity: 1, paymentStatus: "paid" as "paid" | "unpaid", beforeResponse: null as (() => Promise<void>) | null,
    requests: [] as Array<{ params: Stripe.Checkout.SessionCreateParams; key?: string }>, clientReference: "", refundedMinor: 0,
    unpaidInvoices: new Set<string>(), paidTimes: new Map<string, number>() };
  const sessionId = `cs_${crypto.randomUUID()}`;
  const receipts = [
    { invoiceId: "in_original", intentId: "pi_fixture", chargeId: `ch_${sessionId}`, start: NOW, end: NEXT },
    { invoiceId: "in_renewal", intentId: "pi_renewal", chargeId: "ch_fixture", start: NEXT, end: Date.UTC(2026, 2, 31) },
    { invoiceId: "in_third", intentId: "pi_third", chargeId: "ch_third", start: THIRD, end: Date.UTC(2026, 3, 30) },
  ];
  const providerPrice: Stripe.Price = { id: binding.priceId, object: "price", active: true, billing_scheme: "per_unit", created: NOW / 1000,
    currency: price.currency, custom_unit_amount: null, livemode: false, lookup_key: null, metadata: {}, nickname: null,
    product: binding.productId, recurring: recurring ? { interval: "month", interval_count: 1, meter: null, trial_period_days: null, usage_type: "licensed" } : null,
    tax_behavior: "unspecified", tiers_mode: null, transform_quantity: null, type: recurring ? "recurring" : "one_time",
    unit_amount: price.amountMinor, unit_amount_decimal: Stripe.Decimal.from(price.amountMinor) };

  function session(): Stripe.Checkout.Session {
    const original = state.requests[0]?.params;
    return stripeCheckoutSession({ integration_identifier: original?.integration_identifier ?? null,
      ui_mode: original?.ui_mode ?? null, success_url: original?.success_url ?? null, cancel_url: original?.cancel_url ?? null, id: sessionId, client_reference_id: state.clientReference || null,
      mode: recurring ? "subscription" : "payment", customer: customerId, subscription: recurring ? "sub_fixture" : null,
      invoice: recurring ? "in_original" : null, payment_intent: recurring ? null : "pi_fixture", payment_status: state.paymentStatus,
      created: NOW / 1000, expires_at: NOW / 1000 + 3600, url: "https://checkout.example/session", currency: price.currency,
      amount_subtotal: price.amountMinor, amount_total: price.amountMinor });
  }

  function receipt(invoiceId: string) {
    const found = receipts.find((item) => item.invoiceId === invoiceId);
    if (!found) {
      throw new Error(`Unknown synthetic invoice: ${invoiceId}`);
    }
    return found;
  }

  function invoiceLines(invoiceId: string): Stripe.InvoiceLineItem[] {
    const terms = receipt(invoiceId);
    return [{ id: `il_${invoiceId}`, object: "line_item", quantity: state.quantity, quantity_decimal: null, amount: price.amountMinor,
      currency: price.currency, subtotal: price.amountMinor, description: null, discount_amounts: [], discountable: true, discounts: [],
      invoice: invoiceId, livemode: false, metadata: {}, pretax_credit_amounts: [], taxes: [], subscription: "sub_fixture",
      pricing: { type: "price_details", price_details: { price: binding.priceId, product: binding.productId }, unit_amount_decimal: Stripe.Decimal.from(price.amountMinor) },
      parent: { type: "subscription_item_details", invoice_item_details: null,
        subscription_item_details: { invoice_item: null, subscription_item: "si_fixture", subscription: "sub_fixture", proration: false, proration_details: null } },
      period: { start: terms.start / 1000, end: terms.end / 1000 } }];
  }

  function invoice(invoiceId: string): Stripe.Invoice {
    const terms = receipt(invoiceId);
    const paid = receiptPaid(invoiceId);
    return stripeInvoice({ id: invoiceId, customer: customerId, currency: price.currency, created: terms.start / 1000,
      status: paid ? "paid" : "open", status_transitions: { finalized_at: terms.start / 1000, paid_at: paid ? receiptPaidAt(invoiceId) / 1000 : null,
        marked_uncollectible_at: null, voided_at: null }, amount_due: price.amountMinor, amount_paid: paid ? price.amountMinor : 0,
      amount_remaining: paid ? 0 : price.amountMinor, subtotal: price.amountMinor, total: price.amountMinor,
      period_start: terms.start / 1000, period_end: terms.end / 1000, lines: page(invoiceLines(invoiceId)) });
  }

  function charge(intentId: string): Stripe.Charge {
    const terms = receipts.find((item) => item.intentId === intentId);
    if (!terms) {
      throw new Error(`Unknown synthetic intent: ${intentId}`);
    }
    const refunded = intentId === "pi_renewal" ? state.refundedMinor : 0;
    return { id: terms.chargeId, object: "charge", amount: price.amountMinor, amount_captured: price.amountMinor, amount_refunded: refunded,
      application: null, application_fee: null, application_fee_amount: null, balance_transaction: null,
      billing_details: { address: null, email: null, name: null, phone: null, tax_id: null }, calculated_statement_descriptor: null,
      captured: true, created: receiptPaidAt(terms.invoiceId) / 1000, currency: price.currency, customer: customerId, description: null, disputed: false,
      failure_balance_transaction: null, failure_code: null, failure_message: null, fraud_details: null, livemode: false, metadata: {},
      on_behalf_of: null, outcome: null, paid: true, payment_intent: intentId, payment_method: null, payment_method_details: null,
      receipt_email: null, receipt_number: null, receipt_url: null, refunded: refunded === price.amountMinor, review: null,
      shipping: null, source: null, source_transfer: null, statement_descriptor: null, statement_descriptor_suffix: null,
      status: "succeeded", transfer_data: null, transfer_group: null };
  }

  function intent(intentId: string): Stripe.PaymentIntent {
    const terms = receipts.find((item) => item.intentId === intentId);
    if (!terms) {
      throw new Error(`Unknown synthetic intent: ${intentId}`);
    }
    const paid = receiptPaid(terms.invoiceId);
    const captured = paid ? charge(intentId) : null;
    return { id: intentId, object: "payment_intent", allowed_payment_method_types: null, amount: price.amountMinor,
      amount_capturable: 0, amount_received: paid ? price.amountMinor : 0, application: null, application_fee_amount: null,
      automatic_payment_methods: null, canceled_at: null, cancellation_reason: null, capture_method: "automatic", client_secret: null,
      confirmation_method: "automatic", created: captured?.created ?? NOW / 1000, currency: price.currency, customer: customerId,
      customer_account: null, description: null, excluded_payment_method_types: null, last_payment_error: null,
      latest_charge: captured, livemode: false, managed_payments: null, metadata: {}, next_action: null, on_behalf_of: null,
      payment_method: null, payment_method_configuration_details: null, payment_method_options: null, payment_method_types: [],
      processing: null, receipt_email: null, review: null, setup_future_usage: null, shipping: null, source: null,
      statement_descriptor: null, statement_descriptor_suffix: null, status: paid ? "succeeded" : "requires_payment_method", transfer_group: null };
  }

  function invoicePayments(params: Stripe.InvoicePaymentListParams): Stripe.InvoicePayment[] {
    return receipts.filter((item) => (!params.invoice || item.invoiceId === params.invoice)
      && (!params.payment?.payment_intent || item.intentId === params.payment.payment_intent)
      && receiptPaid(item.invoiceId))
      .map((item) => ({ id: `inpay_${item.invoiceId}`, object: "invoice_payment", invoice: item.invoiceId, amount_paid: price.amountMinor,
        amount_requested: price.amountMinor, currency: price.currency, created: item.start / 1000, is_default: true, livemode: false,
        payment: { type: "payment_intent", payment_intent: item.intentId }, status: "paid",
        status_transitions: { canceled_at: null, paid_at: receiptPaidAt(item.invoiceId) / 1000 } }));
  }

  function receiptPaid(invoiceId: string): boolean {
    return !state.unpaidInvoices.has(invoiceId) && (invoiceId !== "in_original" || state.paymentStatus === "paid");
  }

  function receiptPaidAt(invoiceId: string): number {
    return state.paidTimes.get(invoiceId) ?? receipt(invoiceId).start;
  }

  function refunds(chargeId: string): Stripe.Refund[] {
    const captured = charge("pi_renewal");
    return captured.id === chargeId && state.refundedMinor > 0 ? [{ id: `re_${captured.id}`, object: "refund", amount: state.refundedMinor,
      balance_transaction: null, charge: captured.id, created: NEXT / 1000, currency: price.currency, customer: customerId,
      customer_account: null, metadata: {}, payment_intent: captured.payment_intent, payment_method: null, reason: null,
      receipt_number: null, source_transfer_reversal: null, status: "succeeded", transfer_reversal: null }] : [];
  }

  const stripe = { accounts: { retrieve: vi.fn(async () => ({ id: scope.accountId })) },
    checkout: { sessions: { create: vi.fn(async (params: Stripe.Checkout.SessionCreateParams, options: Stripe.RequestOptions) => {
      state.requests.push({ params, key: options.idempotencyKey });
      state.clientReference = params.client_reference_id!;
      await state.beforeResponse?.();
      if (state.loseResponse) {
        throw new Error("lost response");
      }
      return session();
    }), retrieve: vi.fn(async () => session()), list: vi.fn(async (params: Stripe.Checkout.SessionListParams) => page(
      state.clientReference && ((!params.subscription && !params.payment_intent)
        || (recurring && params.subscription === "sub_fixture") || (!recurring && params.payment_intent === "pi_fixture")) ? [session()] : [])),
    listLineItems: vi.fn(async () => page<Stripe.LineItem>([{ id: "li_fixture", object: "item", adjustable_quantity: null,
      quantity: state.quantity, price: providerPrice, currency: price.currency, description: null, metadata: null,
      amount_subtotal: price.amountMinor, amount_total: price.amountMinor, amount_discount: 0, amount_tax: 0, discounts: [], taxes: [] }])) } },
    invoices: { retrieve: vi.fn(async (id: string) => invoice(id)), listLineItems: vi.fn(async (id: string) => page(invoiceLines(id))) },
    invoicePayments: { list: vi.fn(async (params: Stripe.InvoicePaymentListParams) => page(invoicePayments(params))) },
    paymentIntents: { retrieve: vi.fn(async (id: string) => intent(id)) },
    charges: { retrieve: vi.fn(async (id: string) => {
      const terms = receipts.find((item) => item.chargeId === id);
      if (!terms) {
        throw new Error(`Unknown synthetic charge: ${id}`);
      }
      return charge(terms.intentId);
    }) },
    refunds: { list: vi.fn(async (params: Stripe.RefundListParams) => page(refunds(params.charge!))) },
    prices: { retrieve: vi.fn(async () => providerPrice) },
  };
  const local = createTestBillingRuntime(runtimeInput);
  const runtime: StripeCommerceRuntime = {
    ...local,
    checkout: {
      ...local.checkout,
      createProvider: () => createStripeCheckoutProvider({ stripe: stripe as unknown as Stripe, config: { ...scope, scopeValid: true } }),
      injectedProvider: false,
      configuredScope: { ...scope, scopeValid: true },
    },
    projection: {
      projectStripeCheckoutStart: vi.fn(), projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(),
      projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn(),
    },
  };
  function paymentId(invoiceId?: string) {
    return canonicalPaymentId({ scope, kind: invoiceId ? "invoice" : "payment_intent", id: invoiceId ?? "pi_fixture" });
  }
  return { runtime, scope, input, state, stripe, sessionId, customerId, session, invoice, charge, paymentId,
    reader: createTrustedPaymentReader({ runtime: runtime }), ledger: createTestBillingLedger({ database: env.D1_DB, now: () => runtime.now }) };
}

function checkoutEvent(fixture: Awaited<ReturnType<typeof context>>): Stripe.CheckoutSessionCompletedEvent {
  return { ...eventMetadata({ fixture, id: `evt_${fixture.sessionId}` }), type: "checkout.session.completed", data: { object: fixture.session() } };
}

function refundEvent({ fixture, amount = 200 }: { fixture: Awaited<ReturnType<typeof context>>; amount?: number }): Stripe.ChargeRefundedEvent {
  fixture.state.refundedMinor = amount;
  return { ...eventMetadata({ fixture, id: `evt_refund_${fixture.sessionId}`, created: NEXT }),
    type: "charge.refunded", data: { object: fixture.charge("pi_renewal") } };
}

function payment({ fixture, checkout, invoiceId, start, end }: { fixture: Awaited<ReturnType<typeof context>>; checkout: Awaited<ReturnType<typeof startCheckout>>; invoiceId: string; start: number; end: number }): PaymentFact {
  return { ...fixture.scope, eventId: invoiceId, objectId: `line_${invoiceId}`, checkoutSessionId: checkout.purchase.checkoutSessionId!, customerId: fixture.customerId, subscriptionId: "sub_fixture", subscriptionItemId: "si_fixture",
    invoiceId, coverageKey: invoiceId, productId: "prod_fixture", priceId: "price_fixture", quantity: 1, status: "paid", coverageStart: start, coverageEnd: end, anchor: NOW, occurredAt: start };
}

function eventMetadata({ fixture, id, created = NOW }: { fixture: Awaited<ReturnType<typeof context>>; id: string; created?: number }) {
  return { id, object: "event" as const, api_version: null, account: fixture.scope.accountId, created: created / 1000,
    livemode: false, pending_webhooks: 0, request: null };
}

async function expectObservedPayment({ fixture, purchaseId, invoiceId, refundedMinor = 0 }: {
  fixture: Awaited<ReturnType<typeof context>>; purchaseId: string; invoiceId?: string; refundedMinor?: number;
}) {
  const renewed = invoiceId === "in_renewal";
  await expect(fixture.reader.getPayment({ paymentId: fixture.paymentId(invoiceId) })).resolves.toMatchObject({
    ...fixture.scope, source: "native_checkout", purchaseId, buyerId: fixture.input.actorId, target: fixture.input.target,
    customerId: fixture.customerId, invoiceId: invoiceId ?? null, state: "paid", paidAt: renewed ? NEXT : NOW,
    currency: "USD", grossMinor: 200, discountMinor: 0, taxMinor: 0, totalMinor: 200, creditMinor: 0,
    cashPaidMinor: 200, eligibleCashMinor: 200, refundedMinor, eligibleRefundedMinor: refundedMinor,
    refundAllocation: refundedMinor === 200 ? "full" : refundedMinor > 0 ? "single_line" : "none",
    paymentIntentIds: [renewed ? "pi_renewal" : "pi_fixture"],
    chargeIds: [fixture.charge(renewed ? "pi_renewal" : "pi_fixture").id],
    completeness: "complete", reviewReasons: [],
  });
}

function page<T>(items: T[]): Stripe.ApiList<T> {
  return { object: "list", url: "/v1/fixture", data: items, has_more: false };
}
