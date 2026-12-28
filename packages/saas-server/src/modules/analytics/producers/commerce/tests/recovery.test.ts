/** @aiPurpose Verify bounded commerce recovery, original attribution and cursor progress. */
import { expect, it, vi } from "vitest";
import { createCommerceAnalyticsRecovery } from "../recovery";
import { createCommerceAnalytics } from "../producer";
import type { CommerceAnalyticsRecoveryDependencies, CommerceRecoveryProvider, CommerceRecoveryFact } from "../contracts";
import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { policyFixture } from "../../../catalog/fixtures";
import { ANALYTICS_LIMITS } from "../../../contracts";

vi.mock("server-only", () => ({}));
const NOW = 1_790_000_000_000;

function purchaseFixture(): Purchase {
  return { id: "purchase-original", target: { workspaceId: "workspace-original" }, productRef: { id: "product", revision: 1 },
    binding: { provider: "stripe", accountId: "acct_original", mode: "test", productRef: { id: "product", revision: 1 },
      productId: "prod_original", priceId: "price_original", verifiedPrice: { currency: "usd", amountMinor: 100 } },
    quantity: 1, actorId: "original-actor", requestKey: "original-request", createdAt: NOW - 10_000, status: "paid",
    checkoutSessionId: "cs_original", checkoutUrl: "https://checkout.example/original", customerId: "cus_original",
    subscriptionId: "sub_original", subscriptionItemId: null, cancelAt: null };
}

function harness() {
  const sources = {
    listPaymentFacts: vi.fn<CommerceAnalyticsRecoveryDependencies["sources"]["listPaymentFacts"]>().mockResolvedValue([]),
    listCheckouts: vi.fn<CommerceAnalyticsRecoveryDependencies["sources"]["listCheckouts"]>().mockResolvedValue([]),
    readOriginals: vi.fn<CommerceAnalyticsRecoveryDependencies["sources"]["readOriginals"]>().mockResolvedValue([]),
  };
  const projection = { projectStripeCheckoutStart: vi.fn(), projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(), projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn() };
  const stripe = { accounts: { retrieve: vi.fn().mockResolvedValue({ id: "acct_original" }) },
    invoicePayments: { list: vi.fn() }, paymentIntents: { retrieve: vi.fn() }, charges: { retrieve: vi.fn() }, refunds: { list: vi.fn() },
    checkout: { sessions: { retrieve: vi.fn().mockResolvedValue({ id: "cs_original", created: (NOW - 10_000) / 1000 }), listLineItems: vi.fn() } },
    invoices: { retrieve: vi.fn(), listLineItems: vi.fn() }, subscriptions: { retrieve: vi.fn().mockResolvedValue({ id: "sub_original" }) },
  } satisfies CommerceRecoveryProvider;
  const provider = vi.fn<CommerceAnalyticsRecoveryDependencies["provider"]>().mockResolvedValue(stripe);
  const readSource = vi.fn().mockResolvedValue("original-context");
  const cursors = { get: vi.fn().mockResolvedValue(null), put: vi.fn().mockResolvedValue(undefined), delete: vi.fn().mockResolvedValue(undefined) };
  const enabled = vi.fn().mockReturnValue(true);
  const service = createCommerceAnalyticsRecovery({ enabled, sources, contexts: { readSource }, cursors, provider, projection });
  return { service, sources, projection, provider, stripe, readSource, cursors, enabled };
}

function canceledFact(): CommerceRecoveryFact {
  return { accountId: "acct_original", id: "receipt-original", occurredAt: NOW - 5000, purchase: purchaseFixture(), fact: {
    provider: "stripe", accountId: "acct_original", mode: "test", eventId: "evt_original", objectId: "sub_original", customerId: "cus_original",
    subscriptionId: "sub_original", productId: "prod_original", priceId: "price_original", coverageKey: "coverage-original", quantity: 1,
    status: "canceled", coverageStart: NOW - 100_000, coverageEnd: NOW - 5000, anchor: NOW - 100_000, occurredAt: NOW - 5000,
  } };
}

it("does no source, cursor or provider I/O while disabled", async () => {
  const h = harness();
  h.enabled.mockReturnValue(false);
  expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(0);
  expect(h.sources.listPaymentFacts).not.toHaveBeenCalled();
  expect(h.cursors.get).not.toHaveBeenCalled();
  expect(h.provider).not.toHaveBeenCalled();
});

it("bounds two ordered source pages and preserves each source cursor with a TTL", async () => {
  const h = harness();
  h.sources.listPaymentFacts.mockResolvedValue([canceledFact()]);
  h.sources.listCheckouts.mockResolvedValue([{ accountId: "acct_original", purchase: purchaseFixture(), updatedAt: NOW - 3000 }]);
  expect(await h.service.recover({ now: new Date(NOW), limit: 1000 })).toBe(2);
  expect(h.sources.listPaymentFacts).toHaveBeenCalledWith({ now: NOW, limit: 25, cursor: null });
  expect(h.sources.listCheckouts).toHaveBeenCalledWith({ now: NOW, limit: 25, cursor: null });
  expect(h.provider).toHaveBeenCalledOnce();
  expect(h.stripe.accounts.retrieve).toHaveBeenCalledOnce();
  expect(h.projection.projectStripeSubscriptionEnd).toHaveBeenCalledWith(expect.objectContaining({ eventId: "evt_original", occurredAt: NOW - 5000 }));
  expect(h.cursors.put).toHaveBeenCalledWith({ key: "analytics:commerce-recovery-cursor", value: JSON.stringify({ occurredAt: NOW - 5000, id: "receipt-original" }), ttlSeconds: 24 * 60 * 60 });
  expect(h.cursors.put).toHaveBeenCalledWith({ key: "analytics:commerce-checkout-recovery-cursor", value: JSON.stringify({ occurredAt: NOW - 3000, id: "purchase-original" }), ttlSeconds: 24 * 60 * 60 });
});

it("requires stored attribution and the original provider account before reading provider objects", async () => {
  const h = harness();
  h.sources.listPaymentFacts.mockResolvedValue([canceledFact()]);
  h.readSource.mockResolvedValueOnce(null);
  expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(0);
  expect(h.stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  h.readSource.mockResolvedValue("original-context");
  h.stripe.accounts.retrieve.mockResolvedValueOnce({ id: "acct_other" });
  expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(0);
  expect(h.stripe.subscriptions.retrieve).not.toHaveBeenCalled();
});

it("isolates one failed source projection and retains bounded receipt cursor progress", async () => {
  const h = harness();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    h.sources.listPaymentFacts.mockResolvedValue([canceledFact()]);
    h.projection.projectStripeSubscriptionEnd.mockRejectedValueOnce(new Error("sensitive provider detail"));
    expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(0);
    expect(log).toHaveBeenCalledWith("Commerce analytics source recovery failed");
    expect(h.cursors.put).toHaveBeenCalledWith(expect.objectContaining({ value: JSON.stringify({ occurredAt: NOW - 5000, id: "receipt-original" }) }));
  } finally {
    log.mockRestore();
  }
});

it("uses the injected catalog policy and immutable source association for checkout events", async () => {
  const events = { record: vi.fn().mockResolvedValue({ status: "pending" }) };
  const contexts = { bindSource: vi.fn(), readSource: vi.fn().mockResolvedValue("original-context") };
  const policy = policyFixture();
  const approved = policy.items[0];
  const commerce = createCommerceAnalytics({ events, contexts, policy: { ...policy, items: [{ ...approved, item_id: "product-r1" }] },
    catalog: { getProduct: () => ({ id: "product", revision: 1, price: { currency: "USD" } }) } });
  await commerce.recordCheckout({ purchase: purchaseFixture(), occurredAt: NOW - 10_000 });
  expect(contexts.readSource).toHaveBeenCalledWith("commerce:context:purchase-original");
  expect(events.record).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: "commerce:begin_checkout:purchase-original", occurredAt: NOW - 10_000,
    contextId: "original-context", sourceSurface: "web", event: { name: "begin_checkout", params: { currency: "USD", items: [{ ...approved, item_id: "product-r1", quantity: 1 }] } } }));
});

it("deduplicates a source before attribution and preserves invoice priority over its checkout", async () => {
  const h = harness();
  const row = canceledFact();
  const paid = { ...row, fact: { ...row.fact, status: "paid" as const, invoiceId: "in_original" } };
  h.sources.listPaymentFacts.mockResolvedValue([paid, { ...paid, id: "receipt-duplicate" }]);
  h.stripe.invoices.retrieve.mockResolvedValue({ id: "in_original" });
  const lines = Array.from({ length: ANALYTICS_LIMITS.items + 2 }, (_, index) => ({ id: `il_${index}` }));
  h.stripe.invoices.listLineItems.mockReturnValue((async function* () {
    yield* lines;
  })());
  expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(1);
  expect(h.readSource).toHaveBeenCalledOnce();
  expect(h.projection.projectStripeInvoice).toHaveBeenCalledWith(expect.objectContaining({ lines: lines.slice(0, ANALYTICS_LIMITS.items + 1), complete: false, purchase: row.purchase, paid: true }));
  expect(h.stripe.checkout.sessions.retrieve).not.toHaveBeenCalled();
  expect(h.cursors.put).toHaveBeenCalledWith(expect.objectContaining({ value: JSON.stringify({ occurredAt: paid.occurredAt, id: "receipt-duplicate" }) }));
});

it("recovers an attributed checkout and refund using their original source objects", async () => {
  const h = harness();
  const row = canceledFact();
  const checkout = { ...row, fact: { ...row.fact, status: "paid" as const } };
  const refund = { ...row, id: "receipt-refund", fact: { ...row.fact, status: "refunded" as const, chargeId: "ch_original" } };
  const originals = [{ purchaseId: row.purchase.id, fact: checkout.fact }];
  h.sources.listPaymentFacts.mockResolvedValue([checkout, refund]);
  h.sources.readOriginals.mockResolvedValue(originals);
  h.stripe.checkout.sessions.listLineItems.mockResolvedValue({ data: [{ id: "li_original" }], has_more: true });
  h.stripe.charges.retrieve.mockResolvedValue({ id: "ch_original" });
  expect(await h.service.recover({ now: new Date(NOW), limit: 50 })).toBe(2);
  expect(h.projection.projectStripeCheckout).toHaveBeenCalledWith(expect.objectContaining({ complete: false, purchase: row.purchase, paid: true }));
  expect(h.sources.readOriginals).toHaveBeenCalledWith({ purchaseId: row.purchase.id, coverageKey: row.fact.coverageKey, limit: 50 });
  expect(h.projection.projectStripeRefunds).toHaveBeenCalledWith({ charge: { id: "ch_original" }, originals, stripe: h.stripe });
});
