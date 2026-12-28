import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { clockTransportFixture } from "./fixtures";
import { attachSandboxSubscriptionClock, observeSandboxClockAttachment, prepareSandboxSubscriptionClock, prepareSandboxRenewalAdvance, prepareSandboxRenewalSettlement, advanceSandboxRenewalClock, readSandboxSubscriptionRenewal } from "./provider";

vi.mock("server-only", () => ({}));
const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

test("persists exact command before pinned SDK attachment and advances only original boundary", async () => {
  const fixture = await setup();
  const command = await prepareSandboxSubscriptionClock(fixture);
  expect(fixture.writes).toEqual([]);
  expect(JSON.parse(await readFile(fixture.commandPath, "utf8"))).toEqual(command);
  const attachment = await attachSandboxSubscriptionClock(fixture);
  expect(fixture.writes[0]).toMatchObject({ key: command.idempotencyKey, version: "2026-08-26.dahlia" });
  expect(new URLSearchParams(fixture.writes[0].body).get("customer")).toBe(fixture.scope.customerId);
  expect((await attachSandboxSubscriptionClock(fixture)).recovered).toBe(true);
  const advancePath = join(fixture.directory, "advance.json");
  const advance = await prepareSandboxRenewalAdvance({ ...fixture, attachment, commandPath: advancePath });
  expect(advance.frozenTimeSeconds).toBe(fixture.end);
  await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: advancePath });
  expect((await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: advancePath })).recovered).toBe(true);
  expect(fixture.writes).toHaveLength(2);
});

test.each([false, true])("accepted lost attachment response advancing=%s reconciles same Customer without another provider write", async (advancing) => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = advancing;
  await prepareSandboxSubscriptionClock(fixture);
  fixture.control.loseReply = true;
  await expect(attachSandboxSubscriptionClock(fixture)).rejects.toThrow();
  expect(await attachSandboxSubscriptionClock(fixture)).toMatchObject({ recovered: true, state: advancing ? "pending" : "ready" });
  expect(fixture.writes).toHaveLength(1);
});

test("create advancing, repeated pending recovery, then ready authorizes only the original invoice boundary", async () => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = true;
  const command = await prepareSandboxSubscriptionClock(fixture);
  const pending = await attachSandboxSubscriptionClock(fixture);
  expect(pending).toMatchObject({ command, state: "pending", recovered: false });
  expect(pending.clock.frozen_time).toBeLessThan(command.frozenTimeSeconds);
  const boundaryPath = join(fixture.directory, "advance.json");
  await expect(prepareSandboxRenewalAdvance({ ...fixture, attachment: pending, commandPath: boundaryPath }))
    .rejects.toThrow("attachment_pending");
  await expect(readFile(boundaryPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    expect(await attachSandboxSubscriptionClock(fixture)).toMatchObject({ command, state: "pending", recovered: true, clock: { id: pending.clock.id } });
    expect(await observeSandboxClockAttachment({ ...fixture, clockId: pending.clock.id })).toMatchObject({ command, state: "pending" });
  }
  expect(fixture.writes).toHaveLength(1);
  expect(JSON.parse(await readFile(fixture.commandPath, "utf8"))).toEqual(command);
  fixture.control.clock = { ...fixture.control.clock!, frozen_time: command.frozenTimeSeconds, status: "ready", status_details: {} };
  const ready = await observeSandboxClockAttachment({ ...fixture, clockId: pending.clock.id });
  expect(ready).toMatchObject({ command, state: "ready", recovered: true, clock: { id: pending.clock.id } });
  const boundary = await prepareSandboxRenewalAdvance({ ...fixture, attachment: ready, commandPath: boundaryPath });
  expect(boundary).toMatchObject({ clockId: pending.clock.id, frozenTimeSeconds: fixture.end, baselineTimeSeconds: command.frozenTimeSeconds });
  expect(fixture.writes).toHaveLength(1);
  expect(new URLSearchParams(fixture.writes[0].body).get("frozen_time")).toBe(String(command.frozenTimeSeconds));
  expect(fixture.writes[0].key).toBe(command.idempotencyKey);
});

test.each([false, true])("accepted attachment advancing=%s remains observable after23h without another write", async (advancing) => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = advancing;
  const command = await prepareSandboxSubscriptionClock(fixture);
  const attachment = await attachSandboxSubscriptionClock(fixture);
  const expired = { ...command, preparedAt: Date.now() - CHECKOUT_PROVIDER_RETRY_HORIZON_MS - 1 };
  await writeFile(fixture.commandPath, JSON.stringify(expired));
  expect(await attachSandboxSubscriptionClock(fixture)).toMatchObject({ command: expired, state: advancing ? "pending" : "ready", recovered: true });
  expect(await observeSandboxClockAttachment({ ...fixture, clockId: attachment.clock.id }))
    .toMatchObject({ command: expired, state: advancing ? "pending" : "ready", recovered: true });
  expect(fixture.writes).toHaveLength(1);
});

test.each(["customer_missing", "customer_changed", "subscription_changed", "clock_id", "account", "ready_target", "pending_target", "status"])("read-only pending observer refuses %s without create or advance", async (kind) => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = true;
  const command = await prepareSandboxSubscriptionClock(fixture);
  const attachment = await attachSandboxSubscriptionClock(fixture);
  if (kind === "customer_missing" || kind === "customer_changed") {
    fixture.origin.customer.test_clock = kind === "customer_missing" ? null : "clock_foreign";
  }
  if (kind === "subscription_changed") {
    fixture.origin.subscription.test_clock = "clock_foreign";
  }
  if (kind === "clock_id") {
    fixture.control.clock!.id = "clock_foreign";
  }
  if (kind === "account") {
    fixture.scope.accountId = "acct_foreign";
  }
  if (kind === "ready_target") {
    fixture.control.clock!.status = "ready";
    fixture.control.clock!.frozen_time = command.frozenTimeSeconds + 1;
  }
  if (kind === "pending_target") {
    fixture.control.clock!.status_details.advancing!.target_frozen_time += 1;
  }
  if (kind === "status") {
    fixture.control.clock!.status = "internal_failure";
  }
  await expect(observeSandboxClockAttachment({ ...fixture, clockId: attachment.clock.id })).rejects.toThrow("sandbox_subscription");
  expect(fixture.writes).toHaveLength(1);
  expect(JSON.parse(await readFile(fixture.commandPath, "utf8"))).toEqual(command);
});

test("boundary preparation rechecks provider readiness after a returned ready attachment", async () => {
  const fixture = await setup();
  const command = await prepareSandboxSubscriptionClock(fixture);
  const attachment = await attachSandboxSubscriptionClock(fixture);
  fixture.control.clock = { ...fixture.control.clock!, status: "advancing",
    status_details: { advancing: { target_frozen_time: command.frozenTimeSeconds } } };
  const commandPath = join(fixture.directory, "advance.json");
  await expect(prepareSandboxRenewalAdvance({ ...fixture, attachment, commandPath })).rejects.toThrow("attachment_unconfirmed");
  await expect(readFile(commandPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  expect(fixture.writes).toHaveLength(1);
});

test.each(["foreign_subscription", "truncated", "wrong_customer", "wrong_api", "past_time", "changed_command", "expired"])("refuses %s before attachment", async (kind) => {
  const fixture = await setup();
  if (kind === "foreign_subscription") {
    fixture.control.foreignSubscriptions = true;
  }
  if (kind === "truncated") {
    fixture.control.truncated = true;
  }
  if (kind === "wrong_customer") {
    fixture.origin.customer.metadata.teamId = "another_workspace";
  }
  if (kind === "wrong_api") {
    fixture.scope.apiVersion = "latest";
  }
  if (kind === "past_time") {
    fixture.frozenTimeSeconds = fixture.start;
  }
  if (kind === "changed_command" || kind === "expired") {
    const command = await prepareSandboxSubscriptionClock(fixture);
    await writeFile(fixture.commandPath, JSON.stringify({ ...command, ...(kind === "expired"
      ? { preparedAt: Date.now() - 23 * 60 * 60 * 1000 } : { idempotencyKey: "replacement" }) }));
    await expect(attachSandboxSubscriptionClock(fixture)).rejects.toThrow("sandbox_subscription:");
  } else {
    await expect(prepareSandboxSubscriptionClock(fixture)).rejects.toThrow(/sandbox_subscription/);
  }
  expect(fixture.writes).toEqual([]);
});

test.each(["finalization", "maturity"] as const)("prepares %s from original invoice evidence, persists it and recovers the same command", async (purpose) => {
  const fixture = await setupBoundary();
  await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  const invoice = fixture.evidence.invoice;
  const paidAt = fixture.end + 3600;
  if (purpose === "finalization") {
    invoice.status = "draft";
    invoice.amount_paid = 0;
    invoice.status_transitions = { ...invoice.status_transitions, paid_at: null, finalized_at: null };
    invoice.automatically_finalizes_at = fixture.end + 2700;
  } else {
    invoice.status_transitions.paid_at = paidAt;
    fixture.control.clock!.frozen_time = paidAt;
  }
  const commandPath = join(fixture.directory, purpose + ".json");
  const before = fixture.writes.length;
  const command = await prepareSandboxRenewalSettlement({ stripe: fixture.stripe, boundary: fixture.boundary, commandPath, purpose });
  expect(command).toMatchObject({ purpose, clockId: fixture.clock.id, renewalInvoiceId: invoice.id,
    boundaryTimeSeconds: fixture.end, frozenTimeSeconds: purpose === "finalization" ? invoice.automatically_finalizes_at : paidAt + 120 });
  expect(JSON.parse(await readFile(commandPath, "utf8"))).toEqual(command);
  expect(fixture.writes).toHaveLength(before);
  const invoiceRequest = fixture.requests.find((request) => request.path === "/v1/invoices");
  expect(invoiceRequest?.query.get("customer")).toBe(fixture.scope.customerId);
  expect(invoiceRequest?.query.get("subscription")).toBe(fixture.scope.subscriptionId);
  expect(fixture.requests.some((request) => request.path === "/v1/invoices/" + invoice.id + "/lines")).toBe(true);
  const requestCount = fixture.requests.length;
  invoice.automatically_finalizes_at = fixture.end + 4000;
  invoice.status_transitions.paid_at = paidAt + 1000;
  expect(await prepareSandboxRenewalSettlement({ stripe: fixture.stripe, boundary: fixture.boundary, commandPath, purpose })).toEqual(command);
  expect(fixture.requests).toHaveLength(requestCount);
  const result = await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath });
  expect(result.recovered).toBe(false);
  const write = fixture.writes.at(-1)!;
  expect(write.key).toBe(command.idempotencyKey);
  expect(write.version).toBe(fixture.scope.apiVersion);
  expect(new URLSearchParams(write.body).get("frozen_time")).toBe(String(command.frozenTimeSeconds));
  expect((await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath })).recovered).toBe(true);
  expect(fixture.writes).toHaveLength(before + 1);
});

test.each([
  { kind: "missing_deadline", purpose: "finalization" },
  { kind: "fractional_deadline", purpose: "finalization" },
  { kind: "elapsed_deadline", purpose: "finalization" },
  { kind: "coverage_end", purpose: "finalization" },
  { kind: "after_coverage", purpose: "finalization" },
  { kind: "wrong_state", purpose: "finalization" },
  { kind: "missing_paid_at", purpose: "maturity" },
  { kind: "fractional_paid_at", purpose: "maturity" },
  { kind: "already_mature", purpose: "maturity" },
  { kind: "maturity_after_coverage", purpose: "maturity" },
] as const)("refuses $kind settlement without preparing or advancing", async ({ kind, purpose }) => {
  const fixture = await setupBoundary();
  await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  const invoice = fixture.evidence.invoice;
  const end = fixture.evidence.lines[0].period.end;
  invoice.status = purpose === "finalization" ? "draft" : "paid";
  invoice.automatically_finalizes_at = fixture.end + 2700;
  if (kind === "missing_deadline") {
    invoice.automatically_finalizes_at = null;
  }
  if (kind === "fractional_deadline") {
    invoice.automatically_finalizes_at = fixture.end + 0.5;
  }
  if (kind === "elapsed_deadline") {
    invoice.automatically_finalizes_at = fixture.end;
  }
  if (kind === "coverage_end" || kind === "after_coverage") {
    invoice.automatically_finalizes_at = end + (kind === "after_coverage" ? 1 : 0);
  }
  if (kind === "wrong_state") {
    invoice.status = "paid";
  }
  if (kind === "missing_paid_at") {
    invoice.status_transitions.paid_at = null;
  }
  if (kind === "fractional_paid_at") {
    invoice.status_transitions.paid_at = fixture.end + 0.5;
  }
  if (kind === "already_mature") {
    fixture.control.clock!.frozen_time = fixture.end + 120;
  }
  if (kind === "maturity_after_coverage") {
    invoice.status_transitions.paid_at = end - 119;
  }
  const commandPath = join(fixture.directory, "invalid.json");
  const before = fixture.writes.length;
  await expect(prepareSandboxRenewalSettlement({ stripe: fixture.stripe, boundary: fixture.boundary, commandPath, purpose }))
    .rejects.toThrow("sandbox_subscription:settlement_");
  await expect(readFile(commandPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  expect(fixture.writes).toHaveLength(before);
});

test.each(["customer", "subscription", "clock_id", "clock_name", "clock_membership", "subscription_clock", "invoice_customer", "invoice_subscription", "invoice_live", "item", "price", "product", "quantity", "coverage", "proration"])("refuses foreign %s before settlement preparation", async (kind) => {
  const fixture = await setupBoundary();
  await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  fixture.evidence.invoice.automatically_finalizes_at = fixture.end + 2700;
  fixture.evidence.invoice.status = "draft";
  if (kind === "customer") {
    fixture.origin.customer.metadata.teamId = "foreign";
  }
  if (kind === "subscription") {
    fixture.control.foreignSubscriptions = true;
  }
  if (kind === "clock_id") {
    fixture.control.clock!.id = "clock_foreign";
  }
  if (kind === "clock_name") {
    fixture.control.clock!.name = "foreign";
  }
  if (kind === "subscription_clock") {
    fixture.origin.subscription.test_clock = "clock_foreign";
  }
  if (kind === "clock_membership") {
    fixture.origin.customer.test_clock = "clock_foreign";
  }
  if (kind === "invoice_customer") {
    fixture.evidence.invoice.customer = "cus_foreign";
  }
  if (kind === "invoice_subscription") {
    fixture.evidence.invoice.parent!.subscription_details!.subscription = "sub_foreign";
  }
  if (kind === "invoice_live") {
    fixture.evidence.invoice.livemode = true;
  }
  if (kind === "item") {
    fixture.evidence.lines[0].parent!.subscription_item_details!.subscription_item = "si_foreign";
  }
  if (kind === "price") {
    fixture.evidence.lines[0].pricing!.price_details!.price = "price_foreign";
  }
  if (kind === "product") {
    fixture.evidence.lines[0].pricing!.price_details!.product = "prod_foreign";
  }
  if (kind === "quantity") {
    fixture.evidence.lines[0].quantity = 2;
  }
  if (kind === "coverage") {
    fixture.evidence.lines[0].period.start += 1;
  }
  if (kind === "proration") {
    fixture.evidence.lines[0].parent!.subscription_item_details!.proration = true;
  }
  expect(fixture.origin.invoice.parent!.subscription_details!.subscription).toBe(fixture.scope.subscriptionId);
  expect(fixture.origin.lines[0].parent!.subscription_item_details!.subscription_item).toBe(fixture.scope.subscriptionItemId);
  const commandPath = join(fixture.directory, "foreign.json");
  const before = fixture.writes.length;
  await expect(prepareSandboxRenewalSettlement({ stripe: fixture.stripe, boundary: fixture.boundary, commandPath, purpose: "finalization" }))
    .rejects.toThrow("sandbox_subscription");
  await expect(readFile(commandPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  expect(fixture.writes).toHaveLength(before);
});

test.each([false, true])("lost advance response with advancing=%s recovers accepted original target/key without another POST", async (advancing) => {
  const fixture = await setupBoundary();
  fixture.control.advanceAsAdvancing = advancing;
  fixture.control.loseAdvanceReply = true;
  await expect(advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath })).rejects.toThrow();
  const result = await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  expect(result).toMatchObject({ recovered: true, command: fixture.boundary, clock: { status: advancing ? "advancing" : "ready" } });
  const writes = fixture.writes.filter((write) => write.path.endsWith("/advance"));
  expect(writes).toHaveLength(1);
  expect(writes[0].key).toBe(fixture.boundary.idempotencyKey);
  expect(new URLSearchParams(writes[0].body).get("frozen_time")).toBe(String(fixture.end));
  expect(JSON.parse(await readFile(fixture.advancePath, "utf8"))).toEqual(fixture.boundary);
});

test.each(["ready", "advancing"] as const)("accepted %s advance remains recoverable after23h with no extra provider write", async (status) => {
  const fixture = await setupBoundary();
  fixture.control.advanceAsAdvancing = status === "advancing";
  await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  const expired = { ...fixture.boundary, preparedAt: Date.now() - CHECKOUT_PROVIDER_RETRY_HORIZON_MS - 1 };
  await writeFile(fixture.advancePath, JSON.stringify(expired));
  const result = await advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath });
  expect(result).toMatchObject({ command: expired, recovered: true, clock: { status } });
  expect(fixture.writes.filter((write) => write.path.endsWith("/advance"))).toHaveLength(1);
});

test("an absent advance result after23h refuses another write with the original expired key", async () => {
  const fixture = await setupBoundary();
  const expired = { ...fixture.boundary, preparedAt: Date.now() - CHECKOUT_PROVIDER_RETRY_HORIZON_MS - 1 };
  await writeFile(fixture.advancePath, JSON.stringify(expired));
  await expect(advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath }))
    .rejects.toThrow("sandbox_subscription:original_key_window_elapsed");
  expect(fixture.writes.filter((write) => write.path.endsWith("/advance"))).toHaveLength(0);
  expect(JSON.parse(await readFile(fixture.advancePath, "utf8"))).toEqual(expired);
});

test.each(["clock_id", "clock_name", "customer_clock", "subscription_clock", "live", "ready_drift", "advancing_drift", "advancing_missing_target"])("refuses %s before any advance POST", async (kind) => {
  const fixture = await setupBoundary();
  const clock = fixture.control.clock!;
  if (kind === "clock_id") {
    clock.id = "clock_foreign";
  }
  if (kind === "clock_name") {
    clock.name = "foreign";
  }
  if (kind === "customer_clock") {
    fixture.origin.customer.test_clock = "clock_foreign";
  }
  if (kind === "subscription_clock") {
    fixture.origin.subscription.test_clock = "clock_foreign";
  }
  if (kind === "live") {
    clock.livemode = true;
  }
  if (kind === "ready_drift") {
    clock.frozen_time += 1;
  }
  if (kind === "advancing_drift" || kind === "advancing_missing_target") {
    clock.status = "advancing";
    clock.status_details = kind === "advancing_drift" ? { advancing: { target_frozen_time: fixture.end + 1 } } : {};
  }
  await expect(advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath: fixture.advancePath }))
    .rejects.toThrow("sandbox_subscription:clock_");
  expect(fixture.writes.filter((write) => write.path.endsWith("/advance"))).toHaveLength(0);
});

async function setupBoundary() {
  const fixture = await setup();
  await prepareSandboxSubscriptionClock(fixture);
  const attachment = await attachSandboxSubscriptionClock(fixture);
  const advancePath = join(fixture.directory, "advance.json");
  const boundary = await prepareSandboxRenewalAdvance({ stripe: fixture.stripe, attachment, commandPath: advancePath });
  return { ...fixture, attachment, advancePath, boundary };
}

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "promotion-renewal-unit-"));
  directories.push(directory);
  return { ...clockTransportFixture(), directory, commandPath: join(directory, "attach.json"), frozenTimeSeconds: Math.floor(Date.now() / 1000) + 300 };
}

test.each([false, true])("complete SDK read discountedFirst=%s preserves legacy raw events and independent invoice cash", async (discountedFirst) => {
  const fixture = settledTransport({ discountedFirst });
  for (const event of [...fixture.evidence.firstEvents, ...fixture.evidence.events]) {
    event.api_version = "2024-11-20.acacia";
    Object.assign(event.data.object, { parent: null, subscription: fixture.scope.subscriptionId });
  }
  const rawEvents = JSON.stringify([...fixture.evidence.firstEvents, ...fixture.evidence.events]);
  const read = await readSandboxSubscriptionRenewal({ ...fixture, advance: fixture.evidence.advance });
  expect(read.firstCash.cashPaidMinor).toBe(discountedFirst ? 437 : fixture.scope.amountMinor);
  expect(read.renewalCash.cashPaidMinor).toBe(fixture.scope.amountMinor);
  expect(read.firstCash.chargeIds).not.toEqual(read.renewalCash.chargeIds);
  expect(JSON.stringify([...read.firstEvents, ...read.events])).toBe(rawEvents);
  expect(read.events[0].created).toBeLessThan(read.invoice.created);
  expect(fixture.writes).toHaveLength(0);
  for (const invoice of [read.origin.invoice, read.invoice]) {
    const get = fixture.requests.find((request) => request.path === "/v1/invoices/" + invoice.id)!;
    expect(get.query.get("expand[0]")).toBe("discounts");
    const lines = fixture.requests.find((request) => request.path === "/v1/invoices/" + invoice.id + "/lines")!;
    expect(lines.query.get("expand[0]")).toBe("data.discounts");
    expect(lines.query.get("expand[1]")).toBe("data.discount_amounts.discount");
    expect(lines.query.get("limit")).toBe("100");
  }
  const population = fixture.requests.find((request) => request.path === "/v1/invoices")!;
  expect(population.query.get("customer")).toBe(fixture.scope.customerId);
  expect(population.query.get("subscription")).toBe(fixture.scope.subscriptionId);
});

test("the original unexpanded invoice read cannot prove the discounted payment even when all money agrees", async () => {
  const fixture = settledTransport({ discountedFirst: true });
  const unexpanded = await fixture.stripe.invoices.retrieve(fixture.scope.firstInvoiceId);
  expect(unexpanded.discounts).toEqual(["di_first"]);
  expect(unexpanded.total).toBe(437);
  const expanded = await fixture.stripe.invoices.retrieve(fixture.scope.firstInvoiceId, { expand: ["discounts"] });
  expect(expanded.discounts[0]).toMatchObject({ id: "di_first", source: { coupon: "coupon_first" }, promotion_code: "promo_first" });
  fixture.control.omitInvoiceExpansion = true;
  await expect(readSandboxSubscriptionRenewal({ ...fixture, advance: fixture.evidence.advance }))
    .rejects.toThrow("native_money_reconciliation");
  expect(fixture.writes).toHaveLength(0);
});

test.each([false, true])("line-only discount identity omitExpansion=%s is governed by the serialized line request", async (omitExpansion) => {
  const fixture = settledTransport({ discountedFirst: true });
  fixture.origin.invoice.discounts = [];
  fixture.control.omitLineExpansion = omitExpansion;
  const read = readSandboxSubscriptionRenewal({ ...fixture, advance: fixture.evidence.advance });
  if (omitExpansion) {
    await expect(read).rejects.toThrow("native_money_reconciliation");
  } else {
    const evidence = await read;
    expect(evidence.origin.lines[0].discount_amounts![0].discount).toMatchObject({ source: { coupon: "coupon_first" } });
    expect(evidence.firstCash.cashPaidMinor).toBe(437);
  }
  expect(fixture.writes).toHaveLength(0);
});

test.each(["population", "stalled_lines", "ten_line_pages"])("%s cannot turn an incomplete discounted read into acceptance", async (kind) => {
  const fixture = settledTransport({ discountedFirst: true });
  fixture.control.truncated = kind === "population";
  fixture.control.truncatedLines = kind === "stalled_lines";
  fixture.control.endlessLines = kind === "ten_line_pages";
  await expect(readSandboxSubscriptionRenewal({ ...fixture, advance: fixture.evidence.advance }))
    .rejects.toThrow("provider_population_incomplete");
  const reads = fixture.requests.filter((request) => request.path === "/v1/invoices/" + fixture.scope.firstInvoiceId + "/lines");
  if (kind === "population") {
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.length).toBeLessThanOrEqual(2);
  } else {
    expect(reads).toHaveLength(kind === "ten_line_pages" ? 10 : 2);
  }
  expect(reads.slice(1).every((request) => request.query.has("starting_after"))).toBe(true);
  expect(reads.every((request) => request.query.get("expand[1]") === "data.discount_amounts.discount")).toBe(true);
  expect(fixture.writes).toHaveLength(0);
});

function settledTransport({ discountedFirst }: { discountedFirst: boolean }) {
  const fixture = clockTransportFixture({ discountedFirst });
  fixture.origin.customer.test_clock = fixture.clock.id;
  fixture.origin.subscription.test_clock = fixture.clock.id;
  fixture.control.clock = fixture.clock;
  return fixture;
}
