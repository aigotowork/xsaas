import { MAX_SNAPSHOTS_PER_PAYMENT } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Real-D1 evidence for immutable payment observations and history generation/cursor fencing. */
import { env } from "cloudflare:workers";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, test } from "vitest";
import Stripe from "stripe";
import { stripeCheckoutSession } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { teamTable } from "@xsaas/app/db/schema.ts";
import { commercePaymentHistoryTable as histories, commercePaymentSnapshotTable as snapshots } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { syncBuyerHistory, createTrustedPaymentReader, persistPaymentSnapshot, type TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { normalizeCheckoutPayment } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";

const NOW = Date.UTC(2026, 10, 1, 10, 0, 0, 500);
const config = getServerConfig().billing;
const scope = { provider: "stripe", accountId: config.accountId || "acct_history_fixture", mode: config.mode } as const;

describe("payment facts real D1 persistence", () => {
  test("same event replay cannot rewrite a receipt or count the economic payment twice", async () => {
    const f = await fixture();
    const original = snapshot(f);
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: { ...original, cashPaidMinor: 9, observedAt: NOW + 1 }, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: { ...original, eventId: crypto.randomUUID(), observedAt: NOW + 2 }, runtime: f.runtime });
    const stored = await f.db.select().from(snapshots).where(eq(snapshots.paymentId, original.paymentId));
    expect(stored).toHaveLength(2);
    expect(stored.find((row) => row.eventId === original.eventId)?.snapshot).toEqual(original);
    expect(await f.reader.getPayment({ paymentId: original.paymentId })).toMatchObject({ cashPaidMinor: 1000, completeness: "complete" });
    const page = await f.reader.listPayments({ buyerId: f.buyerId, scope });
    expect(page.payments.map((payment) => payment.paymentId)).toEqual([original.paymentId]);
    expect(page.historyComplete).toBe(false);
  });

  test("scope and proven customer coverage are checked independently of observed payment rows", async () => {
    const f = await fixture();
    const original = snapshot(f);
    const foreign = snapshot({ ...f, paymentScope: { ...scope, accountId: `${scope.accountId}_other` } });
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: foreign, runtime: f.runtime });
    await f.db.update(histories).set({ stage: "complete", completeThrough: NOW }).where(f.where);
    const page = await f.reader.listPayments({ buyerId: f.buyerId, scope });
    expect(page.payments.map((payment) => payment.paymentId)).toEqual([original.paymentId]);
    expect(page).toMatchObject({ historyComplete: true, completeThrough: NOW });
    await f.db.update(histories).set({ customerIds: ["cus_unproven"] }).where(f.where);
    expect((await f.reader.listPayments({ buyerId: f.buyerId, scope })).historyComplete).toBe(false);
    expect((await f.reader.listPayments({ buyerId: f.buyerId, scope: foreign })).historyComplete).toBe(false);
  });

  test("original evidence selects the exact retained event independently of latest observations and provider scope", async () => {
    const f = await fixture();
    const original = snapshot(f);
    const latest = { ...original, eventId: crypto.randomUUID(), eventCreatedAt: NOW + 1, observedAt: NOW + 2 };
    const foreign = { ...snapshot({ ...f, paymentScope: { ...scope, accountId: `${scope.accountId}_other` } }),
      eventId: original.eventId, observedAt: NOW + 3 };
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: latest, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: foreign, runtime: f.runtime });
    const selected = await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId });
    expect(selected).toEqual({ original, observations: [latest, original], complete: true });
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: latest.eventId }))
      .toEqual({ original: latest, observations: selected.observations, complete: true });
    expect(await f.reader.getPaymentEvidence({ scope: { ...scope, accountId: foreign.accountId }, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original: null, observations: [], complete: true });
    expect(await f.reader.getPaymentEvidence({ scope: { ...scope, mode: scope.mode === "test" ? "live" : "test" },
      paymentId: original.paymentId, eventId: original.eventId })).toEqual({ original: null, observations: [], complete: true });
    expect(await f.reader.getPaymentEvidence({ scope: foreign, paymentId: foreign.paymentId, eventId: original.eventId }))
      .toEqual({ original: foreign, observations: [foreign], complete: true });
  });

  test("same-scope payment evidence retains ownership conflicts hidden by the buyer-filtered history projection", async () => {
    const f = await fixture();
    const original = snapshot(f);
    // Explicit synthetic retained observation: an ownership conflict, not a second authorized payment.
    const conflict = { ...original, eventId: crypto.randomUUID(), observedAt: NOW + 1, buyerId: crypto.randomUUID(),
      target: { workspaceId: crypto.randomUUID() } };
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    await persistPaymentSnapshot({ snapshot: conflict, runtime: f.runtime });
    const buyerPage = await f.reader.listPayments({ buyerId: f.buyerId, scope });
    expect(buyerPage.payments).toEqual([original]);
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original, observations: [conflict, original], complete: true });
    expect(await f.reader.getPayment({ paymentId: original.paymentId })).toMatchObject({ completeness: "review",
      eligibleCashMinor: null, reviewReasons: ["settled_snapshot_conflict"] });
  });

  test.each(["event", "payment"] as const)("missing original %s stays null without substituting the latest observation", async (missing) => {
    const f = await fixture();
    const original = snapshot(f);
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    const evidence = await f.reader.getPaymentEvidence({ scope,
      paymentId: missing === "payment" ? `${original.paymentId}:missing` : original.paymentId,
      eventId: `${original.eventId}:missing` });
    expect(evidence).toEqual({ original: null, observations: missing === "payment" ? [] : [original], complete: true });
    expect(await f.db.select().from(histories).where(f.where).get()).toMatchObject({ stage: "sessions", completeThrough: null });
  });

  test("complete local evidence and payment enumeration cannot complete provider history or advance its checkpoint", async () => {
    const f = await fixture();
    const original = snapshot(f);
    await persistPaymentSnapshot({ snapshot: original, runtime: f.runtime });
    const checkpoint = await f.db.select().from(histories).where(f.where).get();
    expect(checkpoint).toMatchObject({ stage: "sessions", cursor: null, completeThrough: null });
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original, observations: [original], complete: true });
    expect(await f.reader.listPayments({ buyerId: f.buyerId, scope })).toEqual({ payments: [original], nextCursor: null,
      paymentsComplete: true, historyComplete: false, completeThrough: null });
    expect(await f.db.select().from(histories).where(f.where).get()).toEqual(checkpoint);
  });

  test("the native per-payment ceiling distinguishes an exhaustive boundary from a sentinel and an excluded original", async () => {
    const f = await fixture();
    const original = snapshot(f);
    const observations = Array.from({ length: MAX_SNAPSHOTS_PER_PAYMENT }, (_, index) => index === 0 ? original
      : { ...original, eventId: `${original.eventId}:${index}`, observedAt: NOW + index });
    // Separate native inserts in one D1 batch keep each statement below the bind ceiling without one binding round trip per observation.
    const [firstWrite, ...otherWrites] = observations.map((payment) => f.db.insert(snapshots).values({ provider: payment.provider,
      accountId: payment.accountId, providerMode: payment.mode, paymentId: payment.paymentId, eventId: payment.eventId,
      buyerId: payment.buyerId, workspaceId: payment.target.workspaceId, eventCreatedAt: payment.eventCreatedAt,
      observedAt: payment.observedAt, createdAt: NOW, snapshot: payment }));
    if (!firstWrite) {
      throw new Error("payment_evidence_fixture_requires_observations");
    }
    await f.db.batch([firstWrite, ...otherWrites]);
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original, observations: [...observations].reverse(), complete: true });

    const sentinel = { ...original, eventId: `${original.eventId}:sentinel`, observedAt: NOW + MAX_SNAPSHOTS_PER_PAYMENT };
    await persistPaymentSnapshot({ snapshot: sentinel, runtime: f.runtime });
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original, observations: [sentinel, ...observations.toReversed()], complete: false });

    const newest = { ...original, eventId: `${original.eventId}:beyond`, observedAt: sentinel.observedAt + 1 };
    await persistPaymentSnapshot({ snapshot: newest, runtime: f.runtime });
    expect(await f.reader.getPaymentEvidence({ scope, paymentId: original.paymentId, eventId: original.eventId }))
      .toEqual({ original: null, observations: [newest, sentinel, ...observations.slice(1).toReversed()], complete: false });
    expect(await f.reader.listPayments({ buyerId: f.buyerId, scope })).toMatchObject({ nextCursor: null,
      paymentsComplete: true, historyComplete: false, completeThrough: null });
  });

  test.skipIf(!config.scopeValid)("a late old scan cannot certify completion after a real restart", async () => {
    const f = await fixture();
    let release!: (page: SessionPage) => void;
    let entered!: () => void;
    const reached = new Promise<void>((resolve) => { entered = resolve; });
    let calls = 0;
    const stripe = provider({ sessions: async () => {
      calls += 1;
      if (calls === 1) {
        entered();
        return new Promise<SessionPage>((resolve) => { release = resolve; });
      }
      return { data: [], has_more: false };
    } });
    const oldPage = syncBuyerHistory({ buyerId: f.buyerId, runtime: f.runtime, stripe, scope });
    await reached;
    const restartedRuntime = { ...f.runtime, now: NOW + 10_000 };
    const restarted = await syncBuyerHistory({ buyerId: f.buyerId, runtime: restartedRuntime, stripe, scope, restart: true });
    const current = await f.db.select().from(histories).where(f.where).get();
    expect(current?.scanId).not.toBe(f.scanId);
    expect(restarted).toMatchObject({ status: "scanning", completeThrough: null });
    release({ data: [], has_more: false });
    expect(await oldPage).toMatchObject({ status: "scanning", completeThrough: null });
    expect(await f.db.select().from(histories).where(f.where).get()).toMatchObject({ scanId: current!.scanId, stage: "sessions", completeThrough: null });
    const completed = await syncBuyerHistory({ buyerId: f.buyerId, runtime: restartedRuntime, stripe, scope });
    expect(completed).toMatchObject({ status: "complete", completeThrough: (Math.floor(restartedRuntime.now / 1000) - 1) * 1000 });
  });

  test.skipIf(!config.scopeValid)("two same-generation pages cannot complete or rewind after a cursor advances", async () => {
    const f = await fixture();
    let release!: (page: SessionPage) => void;
    let entered!: () => void;
    const reached = new Promise<void>((resolve) => { entered = resolve; });
    let calls = 0;
    const stripe = provider({ sessions: async () => {
      calls += 1;
      if (calls === 1) {
        entered();
        return new Promise<SessionPage>((resolve) => { release = resolve; });
      }
      return { data: [stripeCheckoutSession({ id: "cs_new_cursor", mode: "subscription" })], has_more: true };
    } });
    const oldPage = syncBuyerHistory({ buyerId: f.buyerId, runtime: f.runtime, stripe, scope });
    await reached;
    await syncBuyerHistory({ buyerId: f.buyerId, runtime: f.runtime, stripe, scope });
    release({ data: [], has_more: false });
    expect(await oldPage).toMatchObject({ status: "scanning", completeThrough: null });
    expect(await f.db.select().from(histories).where(f.where).get()).toMatchObject({ scanId: f.scanId,
      stage: "sessions", cursor: "cs_new_cursor", completeThrough: null });
  });

  test.skipIf(!config.scopeValid)("a stalled external continuation cannot update the D1 checkpoint", async () => {
    const f = await fixture();
    const before = await f.db.select().from(histories).where(f.where).get();
    await expect(syncBuyerHistory({ buyerId: f.buyerId, runtime: f.runtime, scope,
      stripe: provider({ sessions: async () => ({ data: [], has_more: true }) }) })).rejects.toThrow("payment_history_cursor_stalled");
    expect(await f.db.select().from(histories).where(f.where).get()).toEqual(before);
  });
});

async function fixture() {
  const db = drizzle(env.D1_DB.withSession("first-primary"));
  const buyerId = crypto.randomUUID();
  const customerId = `cus_${crypto.randomUUID()}`;
  const scanId = crypto.randomUUID();
  const team = await db.insert(teamTable).values({ name: "Payment history fixture", slug: crypto.randomUUID(), personalOwnerId: buyerId,
    stripeCustomerId: customerId }).returning({ id: teamTable.id }).get();
  await db.insert(histories).values({ provider: scope.provider, accountId: scope.accountId, providerMode: scope.mode, buyerId, customerIds: [customerId], customerIndex: 0,
    scanId, stage: "sessions", cursor: null, startedAt: NOW - 1500, completeThrough: null, reviewReason: null, updatedAt: NOW });
  const runtime = createTestBillingRuntime({ database: env.D1_DB, now: NOW });
  const where = and(eq(histories.buyerId, buyerId), eq(histories.accountId, scope.accountId), eq(histories.providerMode, scope.mode));
  return { db, buyerId, customerId, scanId, workspaceId: team.id, runtime, where, reader: createTrustedPaymentReader({ runtime }) };
}

function snapshot({ buyerId, customerId, workspaceId, paymentScope = scope }: {
  buyerId: string; customerId: string; workspaceId: string; paymentScope?: typeof scope;
}): TrustedPaymentSnapshot {
  return normalizeCheckoutPayment({ scope: paymentScope, owner: { source: "native_checkout", buyerId, purchaseId: crypto.randomUUID(),
    target: { workspaceId }, productRefs: [{ id: "fixture_product", revision: 1 }] }, eventId: crypto.randomUUID(),
    eventCreatedAt: NOW - 1000, observedAt: NOW, complete: true, paidAt: NOW - 1000,
    session: stripeCheckoutSession({ id: `cs_${buyerId}`, customer: customerId, currency: "usd", mode: "payment", created: (NOW - 1500) / 1000,
      status: "complete", payment_status: "paid", payment_intent: `pi_${buyerId}`, amount_subtotal: 1000, amount_total: 1000,
      discounts: [], total_details: { amount_discount: 0, amount_tax: 0, amount_shipping: 0 } }),
    lines: [{ id: "li_fixture", currency: "usd", quantity: 1, amount_subtotal: 1000, amount_total: 1000, amount_discount: 0,
      amount_tax: 0, price: { id: "price_fixture", product: "prod_fixture" } } as Stripe.LineItem],
    cash: { cashPaidMinor: 1000, paymentIntentIds: [`pi_${buyerId}`], chargeIds: [`ch_${buyerId}`], refunds: [], refundedMinor: 0,
      disputed: false, disputeIds: [], reviewReasons: [] } });
}

function provider({ sessions }: { sessions: () => Promise<SessionPage> }): Stripe {
  const stripe = new Stripe("sk_test_fixture");
  Object.assign(stripe, { accounts: { retrieve: async () => ({ id: scope.accountId }) }, invoices: { list: async () => ({ data: [], has_more: false }) },
    checkout: { sessions: { list: sessions } } });
  return stripe;
}

interface SessionPage {
  data: Stripe.Checkout.Session[];
  has_more: boolean;
}
