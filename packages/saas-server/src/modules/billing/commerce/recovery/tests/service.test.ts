import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise native guarded SQL and command interleavings in SQLite; real D1 remains separate. */
import Stripe from "stripe";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts, billingCommerceRequestTable as requests, billingEventTable as events } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { getCheckoutRecovery, inspectCheckoutRecovery, recoverCheckoutLink } from "../service";
import { readCheckoutRecoveryState, saveCheckoutLinkCommand } from "../store";
import { linkOriginalCheckout } from "../../links";
import { startCheckout } from "../../service";
import { handleCommerceStripeEvent } from "../../stripe";
import { processPaymentFact } from "../../payments";
import { stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { createUnknownCheckoutFixture, checkoutOriginalInvoiceLine } from "@xsaas/app/tests/fixtures/checkout-operations.ts";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";

const ports = vi.hoisted(() => ({ stripe: vi.fn(), bind: vi.fn(), record: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({ getStripe: ports.stripe }));
vi.mock("@xsaas/app/config/features/runtime.ts", () => ({ getRuntimeFeatures: async () => ({ billingCheckout: { requested: false, enabled: false } }) }));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ billing: { scopeValid: true, accountId: "acct_checkout", mode: "test" }, switches: { promotionAdmissions: false } }) }));
vi.mock("@xsaas/saas-server/modules/billing/subscriptions/service.ts", () => ({ ensureStripeCustomer: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/producer.ts", () => ({ bindCommerceContext: ports.bind, recordCommerceCheckout: ports.record }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/orders/runtime.ts", () => ({ readPurchaseOrderFacts: vi.fn() }));

vi.mock("@xsaas/saas-server/modules/billing/commerce/facts/stripe-reader.ts", () => ({ recordMonetaryStripeEvent: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/payments.ts", () => ({ processPaymentFact: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/producers/commerce/stripe-projection.ts", () => ({ projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(), projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn() }));

const adapters: ReturnType<typeof createSqliteD1>[] = [];
beforeEach(() => {
  vi.resetAllMocks();
  ports.stripe.mockRejectedValue(new Error("real_provider_forbidden"));
});
afterEach(() => {
  for (const adapter of adapters.splice(0)) {
    adapter.sqlite.close();
  }
});

test("unknown entry is an original native submit with lost provider reply; local read does not inspect or mint", async () => {
  const f = await fixture();
  expect(f.row.checkoutSessionId).toBeNull();
  expect(f.sessions).toHaveLength(1);
  expect(f.createCalls()).toBe(1);
  expect(await getCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({
    link: "unlinked", admissionId: f.admission.admissionId,
    paymentFacts: { phase: "no_facts", count: 0 }, createRetryBefore: f.row.createdAt + CHECKOUT_PROVIDER_RETRY_HORIZON_MS
  });
  expect(f.calls).toEqual([]);
  expect(await financialRows(f)).toEqual([]);
  expect(await getCheckoutRecovery({ input: { ...f.lookup, target: { workspaceId: "other" } }, runtime: createTestBillingRuntime(f.runtime) })).toBeNull();
});

test.each([-1, 0, 1])("recovery at original23h horizon%+dms remains link-only while sales are disabled", async (offset) => {
  const f = await fixture();
  f.runtime.now = f.row.createdAt + CHECKOUT_PROVIDER_RETRY_HORIZON_MS + offset;
  expect(await inspectCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ resolution: "verified_original", coverage: "complete", discovery: "owned_customer" });
  const result = await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  expect(result).toMatchObject({ purchaseId: f.row.id, sessionId: f.checkout.sessionId, replayed: false });
  await expectLinked(f);
  expect(f.createCalls()).toBe(1);
  expect(await financialRows(f)).toEqual([]);
  expect(f.lists.every((list) => list.customerId === f.row.customerId)).toBe(true);
});

test("successful original command replays offline; changed reason/session/target refuses without a second audit", async () => {
  const f = await fixture();
  const first = await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  const runtime = { ...f.runtime, recoveryProvider: undefined };
  f.calls.length = 0;
  expect(await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(runtime) })).toEqual({ ...first, replayed: true });
  for (const changed of [{ ...f.command, reason: "changed" }, { ...f.command, sessionId: "cs_other" }, { ...f.command, target: { workspaceId: "other" } }]) {
    await expect(recoverCheckoutLink({ input: changed, actorId: "staff", runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("checkout_recovery_request_conflict");
  }
  expect(f.calls).toEqual([]);
  expect(ports.stripe).not.toHaveBeenCalled();
  expect(await f.db.select().from(requests)).toHaveLength(1);
  expect(await f.db.select().from(events)).toHaveLength(1);
  expect((await f.db.select().from(events))[0]).toMatchObject({
    type: "checkout.link_recovered", actorKind: "user", actorId: "staff",
    change: { kind: "checkout", action: "link_recovered", purchaseId: f.row.id, sessionId: f.checkout.sessionId, admissionId: f.admission.admissionId }
  });
});

test.each(["no_anchor", "empty", "incomplete", "ambiguous", "account", "hint", "identity"])("%s inspection cannot commit or release the original occupied admission", async (kind) => {
  const f = await fixture();
  let expected = "incomplete";
  if (kind === "no_anchor") {
    await f.db.update(purchases).set({ customerId: null }).where(eq(purchases.id, f.row.id));
    await f.db.update(admissions).set({ checkoutContext: null }).where(eq(admissions.admissionId, f.admission.admissionId));
  } else if (kind === "empty") {
    f.sessions.length = 0;
    expected = "no_match_in_population";
  } else if (kind === "incomplete") {
    let page = 0;
    f.recoveryProvider.listSessions = async () => ({ data: [{ ...f.sessions[0], id: `cs_${++page}` }], has_more: true });
  } else if (kind === "ambiguous") {
    f.sessions.push({ ...f.sessions[0], id: "cs_second" });
    expected = "ambiguous";
  } else if (kind === "account") {
    f.recoveryProvider.scope = { ...f.recoveryProvider.scope, accountId: "acct_drift" };
    expected = "unavailable";
  } else if (kind === "hint") {
    f.command.sessionId = "cs_hint_other";
    expected = "conflict";
  } else {
    f.sessions[0].integration_identifier = "billing_foreign";
    expected = "conflict";
  }
  const before = await f.db.select().from(purchases);
  expect(await inspectCheckoutRecovery({ input: { ...f.lookup, sessionId: f.command.sessionId }, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ resolution: expected, sessionId: null });
  await expect(recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
  expect(await f.db.select().from(purchases)).toEqual(before);
  expect(await f.db.select().from(requests)).toEqual([]);
  expect(await f.db.select().from(events)).toEqual([]);
  expect(await f.db.select().from(admissions)).toHaveLength(1);
  expect(f.createCalls()).toBe(1);
  expect(await financialRows(f)).toEqual([]);
  if (kind === "no_anchor" || kind === "account") {
    expect(f.calls).toEqual([]);
  }
});

test.each(["purchase_only", "admission_only", "no_admission"])("repairs %s from the original exact saved Session without listing", async (kind) => {
  const f = await fixture();
  if (kind === "purchase_only") {
    await f.db.update(purchases).set({ checkoutSessionId: f.checkout.sessionId }).where(eq(purchases.id, f.row.id));
  } else if (kind === "admission_only") {
    await f.db.update(admissions).set({ providerObjectId: f.checkout.sessionId }).where(eq(admissions.admissionId, f.admission.admissionId));
  } else {
    await f.db.delete(admissions).where(eq(admissions.admissionId, f.admission.admissionId));
    await f.db.update(purchases).set({ checkoutSessionId: f.checkout.sessionId }).where(eq(purchases.id, f.row.id));
  }
  const result = await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  expect(result.admissionId).toBe(kind === "no_admission" ? null : f.admission.admissionId);
  expect(f.calls).toEqual(["retrieveSession", "listLines"]);
  expect(f.createCalls()).toBe(1);
  expect((await f.db.select().from(purchases))[0]).toMatchObject({ checkoutSessionId: f.checkout.sessionId, subscriptionId: null });
});

test("an admission failure rolls purchase, command and audit back; retry repairs once", async () => {
  const f = await fixture();
  f.sqlite.exec("CREATE TRIGGER fail_recovery BEFORE UPDATE ON promotion_checkout_admission BEGIN SELECT RAISE(ABORT, 'synthetic_link_failure'); END");
  await expect(recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
  expect(await f.db.select().from(purchases)).toEqual([f.row]);
  expect(await f.db.select().from(requests)).toEqual([]);
  expect(await f.db.select().from(events)).toEqual([]);
  f.sqlite.exec("DROP TRIGGER fail_recovery");
  await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  await expectLinked(f);
});

test("missed admission CAS aborts the entire batch after fresh inspection", async () => {
  const f = await fixture();
  const state = await readCheckoutRecoveryState({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) });
  if (!state) {
    throw new Error("missing_original");
  }
  await f.db.update(admissions).set({ providerObjectId: "cs_other" }).where(eq(admissions.admissionId, f.admission.admissionId));
  await expect(saveCheckoutLinkCommand({ input: f.command, actorId: "staff", state, runtime: createTestBillingRuntime(f.runtime), link: originalLink(f) })).rejects.toThrow();
  expect(await f.db.select().from(purchases)).toEqual([f.row]);
  expect(await f.db.select().from(requests)).toEqual([]);
  expect(await f.db.select().from(events)).toEqual([]);
});

test("two staff commands converge on one Session and logical audit", async () => {
  const f = await fixture();
  const results = await Promise.all([recoverCheckoutLink({ input: f.command, actorId: "staffA", runtime: createTestBillingRuntime(f.runtime) }),
  recoverCheckoutLink({ input: { ...f.command, requestKey: "second-key" }, actorId: "staffB", runtime: createTestBillingRuntime(f.runtime) })]);
  expect(results.map((result) => result.sessionId)).toEqual([f.checkout.sessionId, f.checkout.sessionId]);
  expect(await f.db.select().from(requests)).toHaveLength(2);
  expect(await f.db.select().from(events)).toHaveLength(1);
  await expectLinked(f);
});

test("different observed Session links race at actual SQL; one winner and no losing command/audit", async () => {
  const f = await fixture();
  const state = await readCheckoutRecoveryState({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) });
  if (!state) {
    throw new Error("missing_original");
  }
  const results = await Promise.allSettled([saveCheckoutLinkCommand({ input: f.command, actorId: "staffA", state, runtime: createTestBillingRuntime(f.runtime), link: originalLink(f) }),
  saveCheckoutLinkCommand({ input: { ...f.command, sessionId: "cs_other" }, actorId: "staffB", state, runtime: createTestBillingRuntime(f.runtime), link: { ...originalLink(f), sessionId: "cs_other" } })]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect(await f.db.select().from(requests)).toHaveLength(1);
  expect(await f.db.select().from(events)).toHaveLength(1);
  await expectLinked(f);
});

test("same-Session verified intake primitive and staff command converge without financial writes", async () => {
  const f = await fixture();
  const state = await readCheckoutRecoveryState({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) });
  if (!state) {
    throw new Error("missing_original");
  }
  await Promise.all([linkOriginalCheckout({ purchase: state.row, admission: state.admission, link: originalLink(f), runtime: createTestBillingRuntime(f.runtime) }),
  recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })]);
  await expectLinked(f);
  expect(await financialRows(f)).toEqual([]);
  expect(await f.db.select().from(events)).toHaveLength(1);
});

test("complete/expired inspection only updates original links and clears unusable URL", async () => {
  const f = await fixture();
  f.sessions[0].status = "expired";
  f.sessions[0].url = null;
  await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  expect((await f.db.select().from(purchases))[0]).toMatchObject({ checkoutSessionId: f.checkout.sessionId, checkoutUrl: null, status: "pending", cancelAt: null });
  expect(await financialRows(f)).toEqual([]);
});

test("the original successful native submit remains a valid fixture entrance with both links", async () => {
  const f = await fixture({ loseReply: false });
  await expectLinked(f);
  expect(await startCheckout({ ...f.input, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ purchase: { id: f.row.id, checkoutSessionId: f.checkout.sessionId } });
  expect(f.createCalls()).toBe(1);
});

test("same actor and original key race replays one committed receipt", async () => {
  const f = await fixture();
  const results = await Promise.all([recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) }),
  recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })]);
  expect(results.map((result) => result.replayed).sort()).toEqual([false, true]);
  expect(await f.db.select().from(requests)).toHaveLength(1);
  expect(await f.db.select().from(events)).toHaveLength(1);
});

test("a lost successful D1 batch reply recovers the original durable command", async () => {
  const f = await fixture();
  const session = createTestBillingContext(f.runtime).db.$client;
  const batch = session.batch.bind(session);
  let loseReply = true;
  session.batch = async function lostReplyBatch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const result = await batch<T>(statements);
    if (loseReply) {
      loseReply = false;
      throw new Error("synthetic_post_commit_reply_loss");
    }
    return result;
  };
  expect(await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ replayed: true });
  await expectLinked(f);
  expect(await f.db.select().from(requests)).toHaveLength(1);
  expect(await f.db.select().from(events)).toHaveLength(1);
});

test("local conflicting links refuse before any provider read", async () => {
  const f = await fixture();
  await f.db.update(purchases).set({ checkoutSessionId: f.checkout.sessionId }).where(eq(purchases.id, f.row.id));
  await f.db.update(admissions).set({ providerObjectId: "cs_other" }).where(eq(admissions.admissionId, f.admission.admissionId));
  expect(await inspectCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ resolution: "conflict", reasons: ["local_link_conflict"] });
  await expect(recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
  expect(f.calls).toEqual([]);
  expect(await f.db.select().from(requests)).toEqual([]);
});

test("completed paid or asynchronous unpaid Session links its original invoice item without minting a fact", async () => {
  const f = await fixture();
  Object.assign(f.sessions[0], { status: "complete", payment_status: "paid", url: null, invoice: "in_original", subscription: "sub_original", amount_total: 437 });
  await recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) });
  expect((await f.db.select().from(purchases))[0]).toMatchObject({ status: "pending", checkoutUrl: null, subscriptionId: "sub_original", subscriptionItemId: "si_original" });
  expect(await financialRows(f)).toEqual([]);
  expect(processPaymentFact).not.toHaveBeenCalled();
});

test("late financial updates and original nonnull bindings survive an older verified association", async () => {
  const f = await fixture();
  const state = await readCheckoutRecoveryState({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) });
  if (!state) {
    throw new Error("missing_original");
  }
  await f.db.update(purchases).set({ status: "refunded", cancelAt: f.row.createdAt + 1000, subscriptionId: "sub_original", subscriptionItemId: "si_original" }).where(eq(purchases.id, f.row.id));
  await saveCheckoutLinkCommand({ input: f.command, actorId: "staff", state, link: originalLink(f), runtime: createTestBillingRuntime(f.runtime) });
  expect((await f.db.select().from(purchases))[0]).toMatchObject({ status: "refunded", cancelAt: f.row.createdAt + 1000, subscriptionId: "sub_original", subscriptionItemId: "si_original" });
  await expectLinked(f);
});

test("a deleted purchase required match rolls back its receipt and audit", async () => {
  const f = await fixture();
  const state = await readCheckoutRecoveryState({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) });
  if (!state) {
    throw new Error("missing_original");
  }
  await f.db.delete(purchases).where(eq(purchases.id, f.row.id));
  await expect(saveCheckoutLinkCommand({ input: f.command, actorId: "staff", state, link: originalLink(f), runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
  expect(await f.db.select().from(requests)).toEqual([]);
  expect(await f.db.select().from(events)).toEqual([]);
  expect((await f.db.select().from(admissions))[0].providerObjectId).toBeNull();
});

test("actual signed-event adapter and staff converge at original link SQL; payment intake remains its own caller", async () => {
  const f = await fixture();
  Object.assign(f.sessions[0], { status: "complete", payment_status: "paid", invoice: "in_original", subscription: "sub_original", url: null });
  const invoice = stripeInvoice({
    id: "in_original", customer: f.row.customerId,
    parent: { type: "subscription_details", quote_details: null, subscription_details: { subscription: "sub_original", metadata: {} } }
  });
  const line = checkoutOriginalInvoiceLine({ purchase: { ...((await getCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) }))!.purchase) } });
  const stripe = new Stripe("sk_test_fixture", {
    apiVersion: "2026-08-26.dahlia", httpClient: Stripe.createFetchHttpClient(async (url) => {
      const path = new URL(String(url)).pathname;
      const value = path === "/v1/account" ? { id: f.context.scope.accountId }
        : path === "/v1/invoices/in_original" ? invoice
          : path === "/v1/invoices/in_original/lines" ? { object: "list", data: [line], has_more: false, url: path }
            : path.endsWith("/line_items") ? { object: "list", data: f.lines, has_more: false, url: path } : f.sessions[0];
      return new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
    })
  });
  ports.stripe.mockResolvedValue(stripe);
  const event: Stripe.CheckoutSessionCompletedEvent = {
    id: "evt_original", object: "event", api_version: "2026-08-26.dahlia", account: f.context.scope.accountId,
    created: Math.floor(f.row.createdAt / 1000), livemode: false, pending_webhooks: 1, request: null, type: "checkout.session.completed", data: { object: f.sessions[0] }
  };
  await Promise.all([handleCommerceStripeEvent({ event, stripe, scope: f.context.scope, runtime: { ...createTestBillingRuntime(f.runtime), projection: { projectStripeCheckoutStart: vi.fn(), projectStripeCheckout: vi.fn(), projectStripeInvoice: vi.fn(), projectStripeRefunds: vi.fn(), projectStripeSubscriptionEnd: vi.fn() } } }), recoverCheckoutLink({ input: f.command, actorId: "staff", runtime: createTestBillingRuntime(f.runtime) })]);
  await expectLinked(f);
  expect(await f.db.select().from(events)).toHaveLength(1);
  expect(f.createCalls()).toBe(1);
  expect(processPaymentFact).toHaveBeenCalledOnce();
  expect(processPaymentFact).toHaveBeenCalledWith(expect.objectContaining({ fact: expect.objectContaining({ eventId: event.id, invoiceId: "in_original", subscriptionItemId: "si_original" }) }));
});

async function fixture(options: { loseReply?: boolean } = {}) {
  const adapter = createSqliteD1({ tables: [] });
  adapters.push(adapter);
  for (const table of [purchases, admissions, facts, requests, events]) {
    const config = getTableConfig(table);
    adapter.sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) => `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
    // JSON lookup indexes are outside this adapter; all native identity indexes remain enabled.
    for (const index of config.indexes) {
      if (index.config.columns.every((column) => "name" in column)) {
        adapter.sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${index.config.columns.map((column) => `"${"name" in column ? column.name : ""}"`).join(",")})`);
      }
    }
  }
  const session = adapter.database.withSession("first-primary");
  const nativeBatch = session.batch.bind(session);
  let tail = Promise.resolve();
  session.batch = function queuedBatch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const next = tail.then(() => nativeBatch<T>(statements));
    tail = next.then(() => undefined, () => undefined);
    return next;
  };
  return { ...await createUnknownCheckoutFixture({ database: adapter.database, ...options }), sqlite: adapter.sqlite };
}

function originalLink(f: Awaited<ReturnType<typeof fixture>>) {
  return { sessionId: f.checkout.sessionId, url: f.checkout.url, customerId: f.row.customerId, subscriptionId: null, subscriptionItemId: null };
}
async function expectLinked(f: Awaited<ReturnType<typeof fixture>>) {
  expect((await f.db.select().from(purchases).where(eq(purchases.id, f.row.id)))[0].checkoutSessionId).toBe(f.checkout.sessionId);
  expect((await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId)))[0].providerObjectId).toBe(f.checkout.sessionId);
}
function financialRows(f: Awaited<ReturnType<typeof fixture>>) {
  return f.db.select().from(facts).where(and(eq(facts.purchaseId, f.row.id)));
}
