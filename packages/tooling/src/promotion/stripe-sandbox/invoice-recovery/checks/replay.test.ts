/** @aiPurpose Verify real SDK webhook signatures for retrieved original-event replays without a network listener. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { recoveryFixture } from "./fixture";
import { replaySandboxInvoiceEvents } from "../replay";
import { prepareSandboxThirdInvoice, advanceSandboxThirdClock, recoverSandboxThirdInvoice } from "../provider";

const owned: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const path of owned.splice(0)) {
    await rm(path, { force: true, recursive: true });
  }
});

test("retrieves and signs actual original Event bytes; receipts remain distinct from listener delivery", async () => {
  const fixture = await setup();
  const observed: string[] = [];
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    expect(String(url)).toBe("http://localhost/api/stripe/webhook");
    const signature = new Headers(init.headers).get("stripe-signature")!;
    const event = fixture.stripe.webhooks.constructEvent(String(init.body), signature, "whsec_source_fixture");
    observed.push(event.id);
    return new Response(null, { status: 200 });
  });
  const receipts = await replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: "in_third",
    events: [fixture.originals[0], fixture.originals[0]], baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" });
  expect(observed).toEqual([fixture.originals[0].id, fixture.originals[0].id]);
  expect(receipts.every((row) => row.kind === "locally_signed_original_event_replay" && row.status === 200)).toBe(true);
});

test.each(["remote", "foreign_customer", "too_many", "refused"])("%s replay cannot masquerade as original delivery", async (kind) => {
  const fixture = await setup();
  const send = vi.fn(async () => new Response(null, { status: 409 }));
  vi.stubGlobal("fetch", send);
  const event = fixture.originals[0];
  if (kind === "foreign_customer" && event.data.object.object === "invoice") {
    event.data.object.customer = "cus_foreign";
  }
  await expect(replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: "in_third",
    events: kind === "too_many" ? Array.from({ length: 5 }, () => event) : [event],
    baseUrl: new URL(kind === "remote" ? "https://remote.invalid" : "http://localhost"), secret: "whsec_source_fixture" })).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(kind === "refused" ? 1 : 0);
});

test("legacy failed→paid→duplicate/late-failure replays preserve exact raw versions, wall times and bodies", async () => {
  const fixture = await setup({ legacy: true });
  const failed = fixture.originals[0];
  await recoverSandboxThirdInvoice(fixture);
  const paid = fixture.originals.find((event) => event.type === "invoice.paid")!;
  const events = [paid, failed, paid, failed];
  const payloads: string[] = [];
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const payload = String(init.body);
    const raw = fixture.stripe.webhooks.constructEvent(payload, new Headers(init.headers).get("stripe-signature")!, "whsec_source_fixture");
    expect(raw.api_version).toBe("2024-11-20.acacia");
    expect(raw.created).toBeLessThan(fixture.third.created);
    payloads.push(payload);
    return new Response(null, { status: 200 });
  });
  await replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events, baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" });
  expect(payloads).toEqual(events.map((event) => JSON.stringify(event)));
  expect(fixture.writes.filter((write) => write.path.endsWith("/pay"))).toHaveLength(1);
});

test.each(["version", "time", "body", "account", "status"])("replay refuses changed %s before signing rather than repairing a raw event", async (kind) => {
  const fixture = await setup({ legacy: true });
  const observed = structuredClone(fixture.originals[0]);
  if (kind === "version") {
    observed.api_version = fixture.plan.scope.apiVersion;
  }
  if (kind === "time") {
    observed.created += 1;
  }
  if (kind === "body" && observed.data.object.object === "invoice") {
    observed.data.object.customer = "cus_changed";
  }
  if (kind === "account") {
    fixture.control.accountId = "acct_foreign";
  }
  if (kind === "status" && fixture.originals[0].data.object.object === "invoice") {
    fixture.originals[0].data.object.status = "paid";
    Object.assign(observed, structuredClone(fixture.originals[0]));
  }
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events: [observed], baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" })).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});

test.each([false, true])("delivery acknowledgements may change pending_webhooks without altering signed original content legacy=%s", async (legacy) => {
  const fixture = await setup({ legacy });
  const current = fixture.originals[0];
  const retained = structuredClone(current);
  current.pending_webhooks = 0;
  const before = structuredClone(retained);
  const signed: string[] = [];
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const payload = String(init.body);
    const event = fixture.stripe.webhooks.constructEvent(payload, new Headers(init.headers).get("stripe-signature")!, "whsec_source_fixture");
    expect(event.pending_webhooks).toBe(0);
    expect(event.data).toEqual(retained.data);
    expect(event.api_version).toBe(retained.api_version);
    expect(event.created).toBe(retained.created);
    signed.push(payload);
    return new Response(null, { status: 200 });
  });
  const receipts = await replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events: [retained, retained], baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" });
  expect(signed).toEqual([JSON.stringify(current), JSON.stringify(current)]);
  expect(receipts).toHaveLength(2);
  expect(retained).toEqual(before);
});

test.each([
  { side: "retained", count: -1 }, { side: "retained", count: 0.5 }, { side: "retained", count: Number.NaN },
  { side: "retrieved", count: -1 }, { side: "retrieved", count: 0.5 }, { side: "retrieved", count: Number.NaN },
])("invalid delivery progress is refused before signing $side=$count", async ({ side, count }) => {
  const fixture = await setup();
  const retained = structuredClone(fixture.originals[0]);
  if (side === "retained") {
    retained.pending_webhooks = count;
  } else {
    fixture.originals[0].pending_webhooks = count;
  }
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events: [retained], baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" })).rejects.toThrow("event_delivery_progress");
  expect(send).not.toHaveBeenCalled();
});

test.each(["request", "mode", "type"])("changed immutable %s still refuses replay when delivery progress also changes", async (kind) => {
  const fixture = await setup({ legacy: true });
  const retained = structuredClone(fixture.originals[0]);
  fixture.originals[0].pending_webhooks = 0;
  if (kind === "request") {
    retained.request = { id: "req_changed", idempotency_key: null };
  }
  if (kind === "mode") {
    retained.livemode = true;
  }
  if (kind === "type") {
    retained.type = "invoice.payment_succeeded";
  }
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events: [retained], baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" })).rejects.toThrow("original_replay_event");
  expect(send).not.toHaveBeenCalled();
});

test.each([false, true])("authentication permits the four-event original paid/failed/action/paid tail legacy=%s", async (legacy) => {
  const fixture = await setup({ legacy, authentication: true });
  const failed = fixture.originals.find((event) => event.type === "invoice.payment_failed")!;
  const action = fixture.originals.find((event) => event.type === "invoice.payment_action_required")!;
  await recoverSandboxThirdInvoice(fixture);
  const paid = fixture.originals.find((event) => event.type === "invoice.paid")!;
  const events = structuredClone([paid, failed, action, paid]);
  for (const event of fixture.originals) {
    event.pending_webhooks = 0;
  }
  const ids: string[] = [];
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const event = fixture.stripe.webhooks.constructEvent(String(init.body), new Headers(init.headers).get("stripe-signature")!, "whsec_source_fixture");
    const retained = events.find((item) => item.id === event.id)!;
    expect(event.data).toEqual(retained.data);
    expect(event.created).toBe(retained.created);
    expect(event.api_version).toBe(retained.api_version);
    expect(event.pending_webhooks).toBe(0);
    ids.push(event.id);
    return new Response(null, { status: 200 });
  });
  // The old helper rejects the genuine auth invoice.payment_failed member at original_replay_event.
  const receipts = await replaySandboxInvoiceEvents({ stripe: fixture.stripe, plan: fixture.plan, invoiceId: fixture.third.id,
    events, baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" });
  expect(ids).toEqual([paid.id, failed.id, action.id, paid.id]);
  expect(receipts).toHaveLength(4);
  expect(receipts.every((receipt) => receipt.kind === "locally_signed_original_event_replay" && receipt.status === 200)).toBe(true);
});

test.each(["foreign_invoice", "foreign_customer", "foreign_account", "mode", "version", "time", "body", "unknown_type", "too_many", "refused", "decline_action"])("auth replay retains %s refusal", async (kind) => {
  const fixture = await setup({ authentication: true });
  const source = fixture.originals.find((event) => event.type === (kind === "decline_action" ? "invoice.payment_action_required" : "invoice.payment_failed"))!;
  const observed = structuredClone(source);
  if (kind === "foreign_invoice" && observed.data.object.object === "invoice") {
    observed.data.object.id = "in_foreign";
    Object.assign(source, structuredClone(observed));
  } else if (kind === "foreign_customer" && observed.data.object.object === "invoice") {
    observed.data.object.customer = "cus_foreign";
    Object.assign(source, structuredClone(observed));
  } else if (kind === "foreign_account") {
    fixture.control.accountId = "acct_foreign";
  } else if (kind === "mode") {
    observed.livemode = true;
    Object.assign(source, structuredClone(observed));
  } else if (kind === "version") {
    observed.api_version = `${String(source.api_version)}:changed`;
  } else if (kind === "time") {
    observed.created += 1;
  } else if (kind === "body" && observed.data.object.object === "invoice") {
    observed.data.object.description = "changed";
  } else if (kind === "unknown_type") {
    observed.type = "invoice.updated";
  }
  const send = vi.fn(async () => new Response(null, { status: 409 }));
  vi.stubGlobal("fetch", send);
  await expect(replaySandboxInvoiceEvents({ stripe: fixture.stripe,
    plan: kind === "decline_action" ? { ...fixture.plan, experiment: "decline" } : fixture.plan, invoiceId: fixture.third.id,
    events: kind === "too_many" ? Array.from({ length: 5 }, () => observed) : [observed],
    baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture" })).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(kind === "refused" ? 1 : 0);
});

async function setup({ legacy = false, authentication = false }: { legacy?: boolean; authentication?: boolean } = {}) {
  const directory = await mkdtemp(join(tmpdir(), "commerce-p3-sandbox-replay-unit-"));
  owned.push(directory);
  const fixture = recoveryFixture({ directory, experiment: authentication ? "authentication" : "decline", dualAuthentication: authentication });
  fixture.control.legacyEventShape = legacy;
  fixture.control.eventApiVersion = legacy ? "2024-11-20.acacia" : fixture.plan.scope.apiVersion;
  await prepareSandboxThirdInvoice(fixture);
  await advanceSandboxThirdClock({ input: fixture, purpose: "boundary" });
  await advanceSandboxThirdClock({ input: fixture, purpose: "finalization" });
  return fixture;
}
