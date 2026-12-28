/** @aiPurpose Exercise pinned SDK serialization, original-invoice recovery and guarded cleanup through fake HTTP only. */
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { renewalFixture } from "../../subscription-renewal/fixtures";
import { recoveryFixture } from "./fixture";
import { prepareSandboxThirdInvoice, advanceSandboxThirdClock, readSandboxThirdInvoice, recoverSandboxThirdInvoice, cleanupSandboxThirdInvoice } from "../provider";
import { assertSandboxThirdInvoice } from "../evidence";

const owned: string[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const directory of owned.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test.each([
  { experiment: "decline", legacy: false, discountedFirst: false }, { experiment: "decline", legacy: true, discountedFirst: false },
  { experiment: "authentication", legacy: false, discountedFirst: false }, { experiment: "authentication", legacy: true, discountedFirst: false },
  { experiment: "decline", legacy: false, discountedFirst: true }, { experiment: "decline", legacy: true, discountedFirst: true },
  { experiment: "authentication", legacy: false, discountedFirst: true }, { experiment: "authentication", legacy: true, discountedFirst: true },
] as const)("$experiment legacy=$legacy discountedFirst=$discountedFirst retains same invoice/PI cash and exact owned-method cleanup", async ({ experiment, legacy, discountedFirst }) => {
  const fixture = await makeFixture({ experiment, discountedFirst });
  fixture.control.legacyEventShape = legacy;
  fixture.control.eventApiVersion = legacy ? "2024-11-20.acacia" : fixture.plan.scope.apiVersion;
  await failThird(fixture);
  const failed = await readSandboxThirdInvoice(fixture);
  assertSandboxThirdInvoice({ plan: fixture.plan, accepted: fixture.accepted, evidence: failed, state: "unsettled" });
  expect(JSON.stringify(failed)).not.toContain("pi_source_fixture_secret");
  expect(failed.events[0].api_version).toBe(fixture.control.eventApiVersion);
  expect(failed.events[0].created).toBeLessThan(failed.invoice.created);
  expect(failed.events[0].created).toBeLessThanOrEqual(failed.wallObservedAtSeconds);
  const paid = await recoverSandboxThirdInvoice(fixture);
  assertSandboxThirdInvoice({ plan: fixture.plan, accepted: fixture.accepted, evidence: paid, state: "paid" });
  expect(paid.invoice.id).toBe(failed.invoice.id);
  expect(fixture.accepted.firstCash.cashPaidMinor).toBe(discountedFirst ? 437 : fixture.plan.scope.amountMinor);
  expect(fixture.accepted.renewalCash.cashPaidMinor).toBe(fixture.plan.scope.amountMinor);
  const selected = fixture.requests.filter((request) => request.path === "/v1/invoices/in_third");
  expect(selected.length).toBeGreaterThan(0);
  expect(selected.every((request) => request.query.get("expand[0]") === "discounts")).toBe(true);
  const lineReads = fixture.requests.filter((request) => request.path === "/v1/invoices/in_third/lines");
  expect(lineReads.every((request) => request.query.get("expand[0]") === "data.discounts"
    && request.query.get("expand[1]") === "data.discount_amounts.discount")).toBe(true);
  expect(paid.events.every((event) => event.api_version === fixture.control.eventApiVersion)).toBe(true);
  expect(paid.cash.paymentIntentIds).toEqual([failed.attemptIntent!.id]);
  await advanceSandboxThirdClock({ input: fixture, purpose: "history" });
  await recoverSandboxThirdInvoice(fixture);
  const pay = fixture.writes.filter((write) => write.path.endsWith("/pay"));
  expect(pay).toHaveLength(1);
  expect(Object.fromEntries(pay[0].body)).toEqual({ payment_method: "pm_owned_1", off_session: "true" });
  expect(pay[0].version).toBe(fixture.plan.scope.apiVersion);
  expect(pay[0].key).toBe(fixture.plan.keyPrefix + ":pay");
  const cleanup = await cleanupSandboxThirdInvoice(fixture);
  expect(cleanup.completed).toBe(true);
  expect(cleanup.clockCleanup).toBe("retained_until_automatic_expiry");
  expect(fixture.writes.filter((write) => write.path.endsWith("/detach"))).toHaveLength(2);
  expect(fixture.writes.some((write) => write.path.endsWith("/test_clocks/clock_owned"))).toBe(false);
  const journal = JSON.parse(await readFile(join(fixture.directory, "p3-commands.private.json"), "utf8"));
  expect(journal.thirdInvoiceId).toBe(failed.invoice.id);
});

test("lost pay response is recovered by reading the same settled invoice without another pay", async () => {
  const fixture = await makeFixture();
  await failThird(fixture);
  fixture.control.losePayReply = true;
  await expect(recoverSandboxThirdInvoice(fixture)).rejects.toThrow();
  const paid = await recoverSandboxThirdInvoice(fixture);
  expect(paid.invoice.status).toBe("paid");
  expect(fixture.writes.filter((write) => write.path.endsWith("/pay"))).toHaveLength(1);
});

test("lost method creation is reconciled through the original key before exact cleanup", async () => {
  const fixture = await makeFixture();
  fixture.control.loseMethodReply = true;
  await expect(prepareSandboxThirdInvoice(fixture)).rejects.toThrow();
  expect(fixture.methods.size).toBe(1);
  const cleanup = await cleanupSandboxThirdInvoice(fixture);
  expect(cleanup.completed).toBe(true);
  expect(fixture.methods.size).toBe(1);
  const creates = fixture.writes.filter((write) => write.path === "/v1/payment_methods");
  expect(creates).toHaveLength(2);
  expect(creates[0].key).toBe(creates[1].key);
  expect(fixture.writes.some((write) => write.path.endsWith("/attach"))).toBe(false);
});

test.each(["account", "live", "truncated", "fourth"])("%s drift refuses provider mutation", async (kind) => {
  const fixture = await makeFixture();
  if (kind === "account") {
    fixture.control.accountId = "acct_foreign";
  }
  if (kind === "live") {
    fixture.control.live = true;
  }
  if (kind === "truncated") {
    fixture.control.truncated = true;
  }
  if (kind === "fourth") {
    fixture.control.foreignFourth = true;
  }
  await expect(prepareSandboxThirdInvoice(fixture)).rejects.toThrow();
  expect(fixture.writes).toHaveLength(0);
});

test("expired original key refuses clock mutation, while settled observation remains reusable", async () => {
  const fixture = await makeFixture();
  await failThird(fixture);
  await recoverSandboxThirdInvoice(fixture);
  vi.useFakeTimers();
  vi.setSystemTime(fixture.plan.preparedAt + 23 * 3600_000);
  const before = fixture.writes.length;
  await expect(advanceSandboxThirdClock({ input: fixture, purpose: "history" })).rejects.toThrow("original_key_window_elapsed");
  expect((await recoverSandboxThirdInvoice(fixture)).invoice.status).toBe("paid");
  expect(fixture.writes).toHaveLength(before);
});

test.each(["account", "live", "customer", "subscription", "state", "before_run", "after_observed", "paid_time"])("P3 rejects %s raw event evidence under the shared native proof", async (kind) => {
  const fixture = await makeFixture();
  fixture.control.legacyEventShape = true;
  fixture.control.eventApiVersion = "2024-11-20.acacia";
  await failThird(fixture);
  const evidence = await readSandboxThirdInvoice(fixture);
  const event = evidence.events[0];
  const signed = event.data.object;
  if (signed.object !== "invoice") {
    throw new Error("invoice_fixture_required");
  }
  if (kind === "account") {
    event.account = "acct_foreign";
  }
  if (kind === "live") {
    signed.livemode = true;
  }
  if (kind === "customer") {
    signed.customer = "cus_foreign";
  }
  if (kind === "subscription") {
    Object.assign(signed, { subscription: "sub_foreign" });
  }
  if (kind === "state") {
    signed.status = "paid";
  }
  if (kind === "before_run") {
    event.created = fixture.plan.scope.runStartedAtSeconds - 1;
  }
  if (kind === "after_observed") {
    event.created = evidence.wallObservedAtSeconds + 1;
  }
  if (kind === "paid_time") {
    signed.status_transitions.paid_at = signed.created;
  }
  const writes = fixture.writes.length;
  expect(() => assertSandboxThirdInvoice({ plan: fixture.plan, accepted: fixture.accepted, evidence, state: "unsettled" }))
    .toThrow("sandbox_subscription_evidence:original_event_");
  expect(fixture.writes).toHaveLength(writes);
});

test.each(["before_creation", "at_coverage_end", "after_clock"])("P3 paid time %s remains within the original provider domain", async (kind) => {
  const fixture = await makeFixture();
  await failThird(fixture);
  const evidence = await recoverSandboxThirdInvoice(fixture);
  const paidAt = kind === "before_creation" ? evidence.invoice.created - 1
    : kind === "at_coverage_end" ? evidence.lines[0].period.end : evidence.clock.frozen_time + 1;
  evidence.invoice.status_transitions.paid_at = paidAt;
  const event = evidence.events.find((item) => item.type === "invoice.paid")!;
  if (event.data.object.object !== "invoice") {
    throw new Error("invoice_fixture_required");
  }
  event.data.object.status_transitions.paid_at = paidAt;
  expect(() => assertSandboxThirdInvoice({ plan: fixture.plan, accepted: fixture.accepted, evidence, state: "paid" })).toThrow();
});

async function makeFixture({ experiment = "decline", discountedFirst = false }: {
  experiment?: "decline" | "authentication"; discountedFirst?: boolean;
} = {}) {
  const directory = await mkdtemp(join(tmpdir(), "commerce-p3-sandbox-unit-"));
  owned.push(directory);
  return recoveryFixture({ directory, experiment, accepted: renewalFixture({ discountedFirst }).evidence });
}

async function failThird(fixture: ReturnType<typeof recoveryFixture>) {
  await prepareSandboxThirdInvoice(fixture);
  await advanceSandboxThirdClock({ input: fixture, purpose: "boundary" });
  await advanceSandboxThirdClock({ input: fixture, purpose: "finalization" });
}

test.each(["identity", "owner"])("P3 selected invoice %s disagreement stops recovery before any new provider mutation", async (kind) => {
  const fixture = await makeFixture({ discountedFirst: true });
  await failThird(fixture);
  const writes = fixture.writes.length;
  if (kind === "identity") {
    fixture.control.readInvoiceId = "in_foreign";
  } else {
    fixture.control.readCustomerId = "cus_foreign";
  }
  await expect(recoverSandboxThirdInvoice(fixture)).rejects.toThrow();
  expect(fixture.writes).toHaveLength(writes);
});
