/** @aiPurpose Fake-provider proof that refund retries retain the original payment, command and key. */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import type Stripe from "stripe";
import { canonicalPaymentId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { prepareSandboxRefund, submitSandboxRefund, verifySandboxRefundEvent, type SandboxRefundScope, type SandboxRefundStripe } from "./refunds";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

test("persists before mutation and refunds partial then remaining original cash", async () => {
  const fixture = await setup();
  const command = await prepareSandboxRefund({ ...fixture, stage: "partial" });
  expect(fixture.create).not.toHaveBeenCalled();
  expect(JSON.parse(await readFile(fixture.commandPath, "utf8"))).toEqual(command);
  expect(command.amount).toBe(219);
  const partial = await submitSandboxRefund(fixture);
  expect(fixture.create).toHaveBeenCalledWith({ charge: fixture.scope.chargeId, amount: 219, metadata: command.metadata },
    { idempotencyKey: command.idempotencyKey });
  expect(await submitSandboxRefund(fixture)).toMatchObject({ recovered: true, refund: { id: partial.refund.id } });
  expect(fixture.create).toHaveBeenCalledTimes(1);
  expect(await prepareSandboxRefund({ ...fixture, stage: "partial" })).toEqual(command);
  const fullInput = { ...fixture, commandPath: join(fixture.directory, "full.json") };
  const full = await prepareSandboxRefund({ ...fullInput, stage: "full", partialRefundId: partial.refund.id });
  expect(full).toMatchObject({ amount: 220, baselineRefundedMinor: 219, partialRefundId: partial.refund.id });
  expect(full.idempotencyKey).not.toBe(command.idempotencyKey);
  const result = await submitSandboxRefund(fullInput);
  expect(result.refund.amount).toBe(220);
  expect(await submitSandboxRefund(fullInput)).toMatchObject({ recovered: true, refund: { id: result.refund.id } });
  expect(fixture.create).toHaveBeenCalledTimes(2);
  expect(fixture.charge.amount_refunded).toBe(439);
});

test("recovers an accepted lost response from original charge metadata without another write", async () => {
  const fixture = await setup();
  await prepareSandboxRefund({ ...fixture, stage: "partial" });
  fixture.loseReply = true;
  await expect(submitSandboxRefund(fixture)).rejects.toThrow("transport_lost_after_acceptance");
  expect(await submitSandboxRefund(fixture)).toMatchObject({ recovered: true, refund: { id: "re_1", amount: 219 } });
  expect(fixture.create).toHaveBeenCalledTimes(1);
});

test("lost response before acceptance retries the exact persisted command and key", async () => {
  const fixture = await setup();
  const command = await prepareSandboxRefund({ ...fixture, stage: "partial" });
  fixture.create.mockRejectedValueOnce(new Error("transport_lost_before_acceptance"));
  await expect(submitSandboxRefund(fixture)).rejects.toThrow("transport_lost_before_acceptance");
  await submitSandboxRefund(fixture);
  expect(fixture.create.mock.calls[0]).toEqual(fixture.create.mock.calls[1]);
  expect(fixture.create.mock.calls[1]?.[1]).toEqual({ idempotencyKey: command.idempotencyKey });
});

test("a proved original result survives the retry window but contradictory cash totals fail closed", async () => {
  const fixture = await setup();
  const command = await prepareSandboxRefund({ ...fixture, stage: "partial" });
  await submitSandboxRefund(fixture);
  await writeFile(fixture.commandPath, JSON.stringify({ ...command, preparedAt: Date.now() - 24 * 60 * 60 * 1000 }));
  expect(await submitSandboxRefund(fixture)).toMatchObject({ recovered: true, refund: { id: "re_1" } });
  fixture.charge.amount_refunded -= 1;
  await expect(submitSandboxRefund(fixture)).rejects.toThrow("sandbox_refund_recovered_total_unproved");
  expect(fixture.create).toHaveBeenCalledTimes(1);
});

test.each(["live", "account", "customer", "session", "intent", "charge", "tax", "shipping", "event", "cash", "canonical"])("refuses %s mismatch before a provider write", async (kind) => {
  const fixture = await setup();
  if (kind === "live") {
    fixture.balance.livemode = true;
  }
  if (kind === "account") {
    fixture.account.id = "acct_other";
  }
  if (kind === "customer") {
    fixture.session.customer = "cus_other";
  }
  if (kind === "session") {
    fixture.session.client_reference_id = "other";
  }
  if (kind === "intent") {
    fixture.intent.latest_charge = "ch_other";
  }
  if (kind === "charge") {
    fixture.charge.payment_intent = "pi_other";
  }
  if (kind === "tax") {
    fixture.session.total_details.amount_tax = 1;
  }
  if (kind === "shipping") {
    fixture.session.total_details.amount_shipping = 1;
  }
  if (kind === "event") {
    fixture.event.data.object.id = "cs_test_other";
  }
  if (kind === "cash") {
    fixture.intent.amount_received = 438;
  }
  if (kind === "canonical") {
    fixture.scope.canonicalPaymentId = "other";
  }
  await expect(prepareSandboxRefund({ ...fixture, stage: "partial" })).rejects.toThrow(/sandbox_refund_/);
  expect(fixture.create).not.toHaveBeenCalled();
});

test("blocks changed durable terms and expired absence without rotating a key", async () => {
  const fixture = await setup();
  const command = await prepareSandboxRefund({ ...fixture, stage: "partial" });
  await writeFile(fixture.commandPath, JSON.stringify({ ...command, amount: 220 }));
  await expect(submitSandboxRefund(fixture)).rejects.toThrow("sandbox_refund_command_invalid");
  await writeFile(fixture.commandPath, JSON.stringify({ ...command, preparedAt: Date.now() - 23 * 60 * 60 * 1000 }));
  await expect(submitSandboxRefund(fixture)).rejects.toThrow("sandbox_refund_original_key_window_elapsed");
  expect(fixture.create).not.toHaveBeenCalled();
});

test.each(["pending", "duplicate", "unrelated", "stalled", "incomplete"])("fails closed on %s refund evidence", async (kind) => {
  const fixture = await setup();
  const command = await prepareSandboxRefund({ ...fixture, stage: "partial" });
  const partial = await submitSandboxRefund(fixture);
  if (kind === "pending") {
    partial.refund.status = "pending";
  }
  if (kind === "duplicate") {
    fixture.refunds.push({ ...partial.refund, id: "re_second" });
  }
  if (kind === "unrelated") {
    fixture.refunds.push({ ...partial.refund, id: "re_external", metadata: {} });
  }
  if (kind === "stalled") {
    fixture.list.mockResolvedValue({ data: [], has_more: true });
  }
  if (kind === "incomplete") {
    let page = 0;
    fixture.list.mockImplementation(async () => ({ data: [{ ...partial.refund, id: "re_page" + page++ }], has_more: true }));
  }
  await expect(submitSandboxRefund(fixture)).rejects.toThrow(/sandbox_refund_/);
  expect(fixture.create).toHaveBeenCalledTimes(1);
  expect(JSON.parse(await readFile(fixture.commandPath, "utf8"))).toEqual(command);
});

test("full refund requires the owned successful original partial", async () => {
  const fixture = await setup();
  await expect(prepareSandboxRefund({ ...fixture, stage: "full", partialRefundId: "re_missing" })).rejects.toThrow("sandbox_refund_original_partial_required");
  expect(fixture.create).not.toHaveBeenCalled();
});

const refundEventCases = [
  ...(["embedded", "omitted", "null"] as const).flatMap((representation) =>
    (["original", "foreign_charge", "foreign_customer", "foreign_intent", "live", "wrong_total", "wrong_key", "wrong_type", "receipt_amount", "receipt_owner", "receipt_pending"] as const)
      .map((fault) => ({ representation, fault }))),
  { representation: "embedded", fault: "wrong_refund" } as const,
];

test.each(refundEventCases)("verifies $representation refund-event provenance with $fault", async ({ representation, fault }) => {
  const fixture = await setup();
  await prepareSandboxRefund({ ...fixture, stage: "partial" });
  const receipt = await submitSandboxRefund(fixture);
  const event = { id: "evt_refunded", type: "charge.refunded", livemode: false,
    request: { idempotency_key: receipt.command.idempotencyKey },
    data: { object: { ...fixture.charge, object: "charge",
      ...(representation === "embedded" ? { refunds: { data: [structuredClone(receipt.refund)] } }
        : representation === "null" ? { refunds: null } : {}) } } };
  if (fault === "foreign_charge") {
    event.data.object.id = "ch_foreign";
  }
  if (fault === "foreign_customer") {
    event.data.object.customer = "cus_foreign";
  }
  if (fault === "foreign_intent") {
    event.data.object.payment_intent = "pi_foreign";
  }
  if (fault === "live") {
    event.livemode = true;
  }
  if (fault === "wrong_refund" && "refunds" in event.data.object && event.data.object.refunds) {
    event.data.object.refunds.data = [{ ...receipt.refund, id: "re_other" }];
  }
  if (fault === "wrong_total") {
    event.data.object.amount_refunded = 439;
  }
  if (fault === "wrong_key") {
    event.request.idempotency_key = "other-key";
  }
  if (fault === "wrong_type") {
    event.type = "charge.succeeded";
  }
  if (fault === "receipt_amount") {
    receipt.refund.amount += 1;
  }
  if (fault === "receipt_owner") {
    receipt.refund.metadata = { ...receipt.refund.metadata, promotionRunId: "foreign-run" };
  }
  if (fault === "receipt_pending") {
    receipt.refund.status = "pending";
  }
  const verify = () => verifySandboxRefundEvent({ event: event as unknown as Stripe.Event, receipt });
  if (fault === "original") {
    expect(verify).not.toThrow();
  } else {
    expect(verify).toThrow(fault.startsWith("receipt_")
      ? "sandbox_refund_result_unconfirmed" : "sandbox_refund_original_event_unproved");
  }
});

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "promotion-refund-unit-"));
  directories.push(directory);
  const scope: SandboxRefundScope = { runId: "p1-unit", accountId: "acct_unit", mode: "test", purchaseId: "purchase-unit",
    canonicalPaymentId: canonicalPaymentId({ scope: { provider: "stripe", accountId: "acct_unit", mode: "test" }, kind: "payment_intent", id: "pi_original" }),
    checkoutSessionId: "cs_test_original", paymentIntentId: "pi_original", chargeId: "ch_original", customerId: "cus_original",
    originalEventId: "evt_original", currency: "usd", eligibleCashMinor: 439 };
  const account = { id: scope.accountId };
  const balance = { livemode: false };
  const session = { id: scope.checkoutSessionId, livemode: false, mode: "payment", client_reference_id: scope.purchaseId,
    payment_status: "paid", customer: scope.customerId, payment_intent: scope.paymentIntentId, currency: scope.currency,
    amount_total: scope.eligibleCashMinor, total_details: { amount_tax: 0, amount_shipping: 0 } };
  const intent = { id: scope.paymentIntentId, livemode: false, status: "succeeded", customer: scope.customerId,
    latest_charge: scope.chargeId, currency: scope.currency, amount_received: scope.eligibleCashMinor };
  const charge = { id: scope.chargeId, livemode: false, status: "succeeded", paid: true, captured: true,
    customer: scope.customerId, payment_intent: scope.paymentIntentId, currency: scope.currency,
    amount: scope.eligibleCashMinor, amount_captured: scope.eligibleCashMinor, amount_refunded: 0 };
  const event = { id: scope.originalEventId, livemode: false, type: "checkout.session.completed", data: { object: { id: scope.checkoutSessionId } } };
  const refunds: Stripe.Refund[] = [];
  const list = vi.fn(async () => ({ data: refunds, has_more: false }));
  const fixture = { scope, directory, commandPath: join(directory, "partial.json"), account, balance, session, intent, charge, event,
    refunds, list, loseReply: false, create: vi.fn(), stripe: undefined as unknown as SandboxRefundStripe };
  fixture.create.mockImplementation(async (params: Stripe.RefundCreateParams) => {
    const refund = { id: "re_" + (refunds.length + 1), status: "succeeded", charge: scope.chargeId, payment_intent: scope.paymentIntentId,
      currency: scope.currency, amount: params.amount, metadata: params.metadata } as Stripe.Refund;
    refunds.push(refund);
    charge.amount_refunded += refund.amount;
    if (fixture.loseReply) {
      fixture.loseReply = false;
      throw new Error("transport_lost_after_acceptance");
    }
    return refund;
  });
  fixture.stripe = { accounts: { retrieve: vi.fn(async () => account) }, balance: { retrieve: vi.fn(async () => balance) },
    checkout: { sessions: { retrieve: vi.fn(async () => session) } }, paymentIntents: { retrieve: vi.fn(async () => intent) },
    charges: { retrieve: vi.fn(async () => charge) }, events: { retrieve: vi.fn(async () => event) },
    refunds: { list, create: fixture.create } } as unknown as SandboxRefundStripe;
  return fixture;
}
