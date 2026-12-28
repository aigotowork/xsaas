/** @aiPurpose Check third-invoice financial proof, payment limits and original native rows. */
import { expect, test, vi } from "vitest";
import { advanceSandboxThirdClock, recoverSandboxThirdInvoice } from "../provider";
import { assertSandboxRecoveryEvents } from "../evidence";
import { assertSandboxNativeInvoiceRecovery } from "../native-evidence";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { ReferralSandboxRow } from "../../referral-payments/evidence";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { recoveredFixture, paymentEventFixture, paidCheckpoint, nativeThirdFixture } from "./native.fixture.ts";
vi.mock("server-only", () => ({}));

test.each([
  { experiment: "decline", discountedFirst: false }, { experiment: "authentication", discountedFirst: false },
  { experiment: "decline", discountedFirst: true }, { experiment: "authentication", discountedFirst: true },
] as const)("$experiment discountedFirst=$discountedFirst retains original financial rows, then paid ordinal3 is payment_limit across late replay", async ({ experiment, discountedFirst }) => {
  const fixture = await nativeThirdFixture({ experiment, discountedFirst });
  assertSandboxNativeInvoiceRecovery(fixture);
  const original = structuredClone(fixture.evidence);
  const failedSnapshot = fixture.evidence.records.snapshots.at(-1)!;
  const provider = await recoverSandboxThirdInvoice(fixture.transport);
  await advanceSandboxThirdClock({ input: fixture.transport, purpose: "history" });
  provider.clock.frozen_time += 1;
  fixture.evidence = paidCheckpoint({ fixture, provider });
  const recovered = { ...fixture, provider, stage: "paid" as const };
  assertSandboxNativeInvoiceRecovery(recovered);
  const duplicate = structuredClone(fixture.evidence);
  duplicate.records.snapshots = [...duplicate.records.snapshots, structuredClone(failedSnapshot), structuredClone(failedSnapshot)];
  assertSandboxNativeInvoiceRecovery({ ...recovered, evidence: duplicate, prior: fixture.evidence });
  expect(original.records.grants).toEqual(duplicate.records.grants);
  expect(duplicate.records.ledger).toEqual(fixture.baseline.records.ledger);
  expect(duplicate.records.buckets).toEqual(fixture.baseline.records.buckets);
  expect(duplicate.records.sources).toEqual(fixture.baseline.records.sources);
  expect(duplicate.records.snapshots.slice(0, 2)).toEqual(fixture.baseline.records.snapshots);
  expect(fixture.accepted.firstCash.cashPaidMinor).toBe(discountedFirst ? 437 : fixture.plan.scope.amountMinor);
  expect(duplicate.records.referralPayments).toHaveLength(3);
});

test.each(["grant", "ledger", "eligibility", "coverage", "reward"])("refuses %s mutation during a nonpaid observation", async (kind) => {
  const fixture = await nativeThirdFixture({ experiment: "decline" });
  if (kind === "grant") {
    fixture.evidence.records.grants = [...fixture.evidence.records.grants, { grantId: "unearned" }];
  }
  if (kind === "ledger") {
    fixture.evidence.records.ledger = [{ ...fixture.evidence.records.ledger[0], availableDelta: 0 }, ...fixture.evidence.records.ledger.slice(1)];
  }
  if (kind === "eligibility") {
    (fixture.evidence.records.snapshots.at(-1)!.snapshot as TrustedPaymentSnapshot).eligibleCashMinor = 1;
  }
  if (kind === "coverage") {
    fixture.evidence.records.paymentFacts = [...fixture.evidence.records.paymentFacts, { ...fixture.evidence.records.paymentFacts[0],
      coverageKey: "unearned", fact: { invoiceId: fixture.provider.invoice.id } }];
  }
  if (kind === "reward") {
    fixture.evidence.records.referralPayments = [...fixture.evidence.records.referralPayments, { canonicalPaymentId: "third", receipt: {} }];
  }
  expect(() => assertSandboxNativeInvoiceRecovery(fixture)).toThrow();
});

test.each([
  { experiment: "decline", discountedFirst: false }, { experiment: "authentication", discountedFirst: false },
  { experiment: "decline", discountedFirst: true }, { experiment: "authentication", discountedFirst: true },
] as const)("native $experiment discountedFirst=$discountedFirst proof uses legacy wall events through failure, paid and late replay", async ({ experiment, discountedFirst }) => {
  const fixture = await nativeThirdFixture({ experiment, discountedFirst });
  for (const event of [...fixture.provider.events, ...fixture.transport.originals]) {
    event.api_version = "2024-11-20.acacia";
    if (event.data.object.object === "invoice") {
      Object.assign(event.data.object, { parent: null, subscription: fixture.plan.scope.subscriptionId });
    }
  }
  expect(assertSandboxRecoveryEvents({ plan: fixture.plan, evidence: fixture.provider, state: "unsettled" })).toHaveLength(1);
  assertSandboxNativeInvoiceRecovery(fixture);
  const failedSnapshot = structuredClone(fixture.evidence.records.snapshots.at(-1)!);
  fixture.transport.control.legacyEventShape = true;
  fixture.transport.control.eventApiVersion = "2024-11-20.acacia";
  const provider = await recoverSandboxThirdInvoice(fixture.transport);
  await advanceSandboxThirdClock({ input: fixture.transport, purpose: "history" });
  provider.clock.frozen_time += 1;
  fixture.evidence = paidCheckpoint({ fixture, provider });
  const recovered = { ...fixture, provider, stage: "paid" as const };
  expect(assertSandboxRecoveryEvents({ plan: fixture.plan, evidence: provider, state: "paid" })).toHaveLength(1);
  const failed = provider.events.find((event) => event.type !== "invoice.paid")!;
  assertSandboxNativeInvoiceRecovery(recovered);
  const duplicate = structuredClone(fixture.evidence);
  duplicate.records.snapshots = [...duplicate.records.snapshots, failedSnapshot, structuredClone(failedSnapshot)];
  assertSandboxNativeInvoiceRecovery({ ...recovered, evidence: duplicate, prior: fixture.evidence });
  expect(duplicate.records.grants).toEqual(fixture.baseline.records.grants);
  expect(failed.created).toBeLessThan(provider.invoice.created);
});

test("the native-shaped paid append is required, not optional, and event ordering is irrelevant", async () => {
  const recovered = await recoveredFixture();
  expect(recovered.evidence.records.events).toHaveLength(recovered.baseline.records.events.length + 1);
  assertSandboxNativeInvoiceRecovery(recovered);
  const reordered = structuredClone(recovered.evidence);
  reordered.records.events = [...reordered.records.events].reverse();
  assertSandboxNativeInvoiceRecovery({ ...recovered, evidence: reordered, prior: recovered.evidence });
  const missing = structuredClone(recovered.evidence);
  missing.records.events = recovered.baseline.records.events;
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence: missing })).toThrow("paid_event_fact_population");
});

test.each(["removed", "payload", "sequence", "duplicate_id"])("original billing event %s still refuses", async (kind) => {
  const fixture = await nativeThirdFixture({ experiment: "decline" });
  const events = [...fixture.evidence.records.events];
  if (kind === "removed") {
    events.shift();
  } else if (kind === "duplicate_id") {
    events.push({ ...events[0], sequence: events.length + 1 });
  } else {
    events[0] = { ...events[0], ...(kind === "sequence" ? { sequence: 99 } : { reason: "changed-original" }) };
  }
  fixture.evidence.records.events = events;
  expect(() => assertSandboxNativeInvoiceRecovery(fixture)).toThrow();
});

test.each(["payment.paid", "payment.pending", "payment.canceled", "credits.granted"])("unsettled observation cannot append %s", async (type) => {
  const fixture = await nativeThirdFixture({ experiment: "decline" });
  fixture.evidence.records.events = [...fixture.evidence.records.events, { eventId: "unexpected", sequence: 10, type }];
  expect(() => assertSandboxNativeInvoiceRecovery(fixture)).toThrow("unsettled_event_append");
});

test.each([
  "missing", "duplicate", "orphan", "cleanup", "actor", "target", "request", "source", "change", "time", "created", "schema", "type", "link", "sequence", "raw_fact", "extra_fact",
])("paid event contract refuses %s corruption", async (kind) => {
  const recovered = await recoveredFixture();
  const evidence = structuredClone(recovered.evidence);
  const last = evidence.records.events.at(-1)!;
  const originals = evidence.records.events.slice(0, -1);
  let changed: ReferralSandboxRow = { ...last };
  if (kind === "missing") {
    evidence.records.events = originals;
  } else if (kind === "duplicate" || kind === "orphan" || kind === "cleanup") {
    evidence.records.events = [...evidence.records.events, { ...last, sequence: Number(last.sequence) + 1,
      ...(kind === "duplicate" ? {} : { eventId: "unexpected", type: kind === "cleanup" ? "payment.canceled" : "payment.paid" }) }];
  } else if (kind === "raw_fact" || kind === "extra_fact") {
    const row = evidence.records.paymentFacts.at(-1)!;
    if (kind === "raw_fact") {
      evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), { ...row, fact: { ...(row.fact as PaymentFact), accountId: "foreign" } }];
    } else {
      evidence.records.paymentFacts = [...evidence.records.paymentFacts, { ...row, fact: { ...(row.fact as PaymentFact), invoiceId: "unrelated" } }];
    }
  } else {
    const mutations: Record<string, ReferralSandboxRow> = {
      actor: { actorKind: "user", actorId: "foreign" }, target: { workspaceId: "foreign", scopeKey: JSON.stringify(["foreign", null, null]) },
      request: { requestKey: "another-request" }, source: { sourceId: "foreign", correlationId: "foreign" },
      change: { change: JSON.stringify({ kind: "payment", action: "paid", productRef: recovered.plan.scope.productRef,
        coverageStart: recovered.plan.boundary * 1000 + 1, coverageEnd: recovered.provider.lines[0].period.end * 1000 }) },
      time: { occurredAt: Number(last.occurredAt) + 1 }, created: { createdAt: Number(last.createdAt) + 1 },
      schema: { schemaVersion: 2 }, type: { type: "payment.canceled", reason: "canceled" }, link: { grantId: "unearned", fulfillmentId: "unearned" }, sequence: { sequence: 1 },
    };
    changed = { ...changed, ...mutations[kind] };
    evidence.records.events = [...originals, changed];
  }
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence })).toThrow();
});

test("a further well-joined paid append still violates the full accepted replay event set", async () => {
  const recovered = await recoveredFixture();
  const provider = structuredClone(recovered.provider);
  const paid = provider.events.find((event) => event.type === "invoice.paid")!;
  provider.events.push({ ...paid, id: "evt_another_paid" });
  const evidence = structuredClone(recovered.evidence);
  const row = evidence.records.paymentFacts.at(-1)!;
  const fact = { ...(row.fact as PaymentFact), eventId: "evt_another_paid" };
  evidence.records.paymentFacts = [...evidence.records.paymentFacts, { ...row, id: "fact_another", eventId: fact.eventId, fact }];
  evidence.records.events = [...evidence.records.events, paymentEventFixture({ scope: recovered.plan.scope, fact,
    createdAt: Number(row.createdAt), sequence: Number(evidence.records.events.at(-1)!.sequence) + 1 })];
  assertSandboxNativeInvoiceRecovery({ ...recovered, provider, evidence });
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, provider, evidence, prior: recovered.evidence })).toThrow("replay_changed:events");
});

test("a completed third paid replay may advance only processedAt while preserving the full fact and accepted event stream", async () => {
  const recovered = await recoveredFixture();
  const evidence = structuredClone(recovered.evidence);
  const before = evidence.records.paymentFacts.at(-1)!;
  const row: ReferralSandboxRow = { ...before, processedAt: Number(before.processedAt) + 1000 };
  evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), row].reverse();
  // Native markProcessed refreshes this completion timestamp; the old whole-row verifier rejects replay_changed:paymentFacts.
  assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior: recovered.evidence });
  assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior: structuredClone(evidence) });
  expect(evidence.records.events).toEqual(recovered.evidence.records.events);
  expect(evidence.records.paymentFacts.find((item) => item.id === row.id)).toEqual({
    ...recovered.evidence.records.paymentFacts.at(-1)!, processedAt: row.processedAt,
  });
});

test.each(["null", "missing", "rollback", "fractional", "unsafe", "string", "nan", "before_created"])("third paid replay refuses %s processedAt", async (kind) => {
  const recovered = await recoveredFixture();
  const prior = structuredClone(recovered.evidence);
  const before = prior.records.paymentFacts.at(-1)!;
  const original: ReferralSandboxRow = { ...before, processedAt: Number(before.processedAt) + 2000 };
  prior.records.paymentFacts = [...prior.records.paymentFacts.slice(0, -1), original];
  const evidence = structuredClone(prior);
  const row = evidence.records.paymentFacts.at(-1)!;
  const mutations: ReferralSandboxRow = { null: null, missing: undefined, rollback: Number(original.processedAt) - 1,
    fractional: Number(original.processedAt) + 0.5, unsafe: Number.MAX_SAFE_INTEGER + 1,
    string: String(original.processedAt), nan: Number.NaN, before_created: Number(original.createdAt) - 1 };
  evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), { ...row, processedAt: mutations[kind] }];
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior }))
    .toThrow(kind === "rollback" ? "replay_payment_progress" : "third_original_coverage");
});

test.each(["unprocessed", "scheduled"])("completed replay cannot conceal a %s prior fact", async (kind) => {
  const recovered = await recoveredFixture();
  const prior = structuredClone(recovered.evidence);
  const row = prior.records.paymentFacts.at(-1)!;
  prior.records.paymentFacts = [...prior.records.paymentFacts.slice(0, -1), { ...row,
    ...(kind === "unprocessed" ? { processedAt: null } : { nextAttemptAt: Number(row.processedAt) + 1000 }) }];
  const evidence = structuredClone(recovered.evidence);
  const current = evidence.records.paymentFacts.at(-1)!;
  evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), { ...current, processedAt: Number(current.processedAt) + 2000 }];
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior })).toThrow("replay_payment_progress");
});

test.each([
  "id", "purchaseId", "provider", "accountId", "providerMode", "eventId", "objectId", "status", "coverageKey", "coverageStart",
  "coverageEnd", "anchor", "occurredAt", "fact", "nextAttemptAt", "createdAt", "unexpectedMetadata",
])("processedAt progress never permits a change to fact column %s", async (field) => {
  const recovered = await recoveredFixture();
  const evidence = structuredClone(recovered.evidence);
  const row = evidence.records.paymentFacts.at(-1)!;
  const value = field === "fact" ? { ...(row.fact as PaymentFact), quantity: 2 }
    : typeof row[field] === "number" ? Number(row[field]) + 1 : `${String(row[field])}:changed`;
  evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), { ...row, processedAt: Number(row.processedAt) + 1000, [field]: value }];
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior: recovered.evidence })).toThrow();
});

test.each([0, 1])("third processing progress keeps original P2 invoice %s fact rows fully unchanged", async (index) => {
  const recovered = await recoveredFixture();
  const evidence = structuredClone(recovered.evidence);
  const facts = evidence.records.paymentFacts;
  evidence.records.paymentFacts = facts.map((row, position) => {
    if (position === index) {
      return { ...row, processedAt: Number(row.processedAt) + 1 };
    }
    return position === facts.length - 1 ? { ...row, processedAt: Number(row.processedAt) + 1000 } : row;
  });
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior: recovered.evidence })).toThrow("original_coverage_changed");
});

test.each(["cash", "original_event", "paid_event", "grant", "ledger"])("third processing progress still refuses %s changes", async (kind) => {
  const recovered = await recoveredFixture();
  const evidence = structuredClone(recovered.evidence);
  const row = evidence.records.paymentFacts.at(-1)!;
  evidence.records.paymentFacts = [...evidence.records.paymentFacts.slice(0, -1), { ...row, processedAt: Number(row.processedAt) + 1000 }];
  if (kind === "cash") {
    (evidence.records.snapshots.at(-1)!.snapshot as TrustedPaymentSnapshot).eligibleCashMinor = recovered.plan.scope.amountMinor + 1;
  } else if (kind === "original_event") {
    evidence.records.events = [{ ...evidence.records.events[0], reason: "changed-original" }, ...evidence.records.events.slice(1)];
  } else if (kind === "paid_event") {
    const event = evidence.records.events.at(-1)!;
    evidence.records.events = [...evidence.records.events.slice(0, -1), { ...event, sequence: Number(event.sequence) + 1 }];
  } else if (kind === "grant") {
    evidence.records.grants = [{ ...evidence.records.grants[0], amount: 999 }, ...evidence.records.grants.slice(1)];
  } else {
    evidence.records.ledger = [{ ...evidence.records.ledger[0], availableDelta: 999 }, ...evidence.records.ledger.slice(1)];
  }
  expect(() => assertSandboxNativeInvoiceRecovery({ ...recovered, evidence, prior: recovered.evidence })).toThrow();
});

test.each([
  { reverse: false, duplicate: false }, { reverse: true, duplicate: false },
  { reverse: false, duplicate: true }, { reverse: true, duplicate: true },
])("authentication dual originals use shared native merge reverse=$reverse duplicate=$duplicate", async ({ reverse, duplicate }) => {
  const fixture = await nativeThirdFixture({ experiment: "authentication", dualAuthentication: true });
  const originals = fixture.evidence.records.snapshots.slice(fixture.baseline.records.snapshots.length);
  const rows = structuredClone(reverse ? [...originals].reverse() : originals);
  for (const [index, row] of rows.entries()) {
    (row.snapshot as TrustedPaymentSnapshot).observedAt += index;
  }
  const repeats = duplicate ? structuredClone(rows) : [];
  for (const row of repeats) {
    (row.snapshot as TrustedPaymentSnapshot).observedAt += 10;
  }
  fixture.evidence.records.snapshots = [...fixture.baseline.records.snapshots, ...rows, ...repeats];
  const snapshots = fixture.evidence.records.snapshots.slice(fixture.baseline.records.snapshots.length)
    .map((row) => row.snapshot as TrustedPaymentSnapshot);
  expect(new Set(snapshots.map((snapshot) => snapshot.state))).toEqual(new Set(["failed", "pending"]));
  expect(fixture.provider.attemptIntent).toMatchObject({ status: "requires_action", requiresAction: true, amount_received: 0 });
  expect(mergePaymentSnapshots({ snapshots, complete: true })).toMatchObject({ state: "failed", paidAt: null,
    cashPaidMinor: 0, eligibleCashMinor: null, eligibleRefundedMinor: null });
  // The old experiment-based pending assertion refuses this valid native failed aggregate.
  assertSandboxNativeInvoiceRecovery(fixture);
  assertSandboxNativeInvoiceRecovery({ ...fixture, prior: structuredClone(fixture.evidence) });
  expect(fixture.evidence.records.paymentFacts).toEqual(fixture.baseline.records.paymentFacts);
  expect(fixture.evidence.records.events).toEqual(fixture.baseline.records.events);
});

test.each([
  "unknown_event", "foreign_invoice", "foreign_account", "foreign_mode", "foreign_buyer", "foreign_workspace", "foreign_purchase", "outer_identity",
  "wrong_attempt_state", "paid_state", "paid_at", "cash", "eligible", "refund", "coverage", "receipt", "grant", "bucket", "ledger", "event",
  "provider_customer", "provider_time",
])("dual authentication originals still refuse %s", async (kind) => {
  const fixture = await nativeThirdFixture({ experiment: "authentication", dualAuthentication: true });
  let action = structuredClone(fixture.evidence.records.snapshots.at(-1)!);
  const snapshot = action.snapshot as TrustedPaymentSnapshot;
  if (kind === "unknown_event") {
    snapshot.eventId = "evt_unknown";
  } else if (kind === "foreign_invoice") {
    snapshot.invoiceId = "in_foreign";
  } else if (kind === "foreign_account") {
    snapshot.accountId = "acct_foreign";
  } else if (kind === "foreign_mode") {
    snapshot.mode = "live";
  } else if (kind === "foreign_buyer") {
    snapshot.buyerId = "foreign";
  } else if (kind === "foreign_workspace") {
    snapshot.target = { workspaceId: "foreign" };
  } else if (kind === "foreign_purchase") {
    snapshot.purchaseId = "foreign";
  } else if (kind === "outer_identity") {
    action = { ...action, paymentId: "foreign" };
  } else if (kind === "wrong_attempt_state") {
    snapshot.state = "failed";
  } else if (kind === "paid_state") {
    snapshot.state = "paid";
  } else if (kind === "paid_at") {
    snapshot.paidAt = fixture.plan.boundary * 1000;
  } else if (kind === "cash") {
    snapshot.cashPaidMinor = 1;
  } else if (kind === "eligible") {
    snapshot.eligibleCashMinor = 1;
  } else if (kind === "refund") {
    snapshot.eligibleRefundedMinor = 1;
  } else if (kind === "coverage") {
    fixture.evidence.records.paymentFacts = [...fixture.evidence.records.paymentFacts, { ...fixture.evidence.records.paymentFacts[0],
      coverageKey: "unearned", fact: { invoiceId: fixture.provider.invoice.id } }];
  } else if (kind === "receipt") {
    fixture.evidence.records.referralPayments = [...fixture.evidence.records.referralPayments, { canonicalPaymentId: "third", receipt: {} }];
  } else if (kind === "grant" || kind === "bucket" || kind === "ledger") {
    const collection = kind === "grant" ? "grants" : kind === "bucket" ? "buckets" : "ledger";
    fixture.evidence.records[collection] = [{ ...fixture.evidence.records[collection][0], availableDelta: 999 }, ...fixture.evidence.records[collection].slice(1)];
  } else if (kind === "event") {
    fixture.evidence.records.events = [...fixture.evidence.records.events, { eventId: "unearned", sequence: 10, type: "payment.paid" }];
  } else {
    const event = fixture.provider.events.find((item) => item.type === "invoice.payment_failed")!;
    if (kind === "provider_customer" && event.data.object.object === "invoice") {
      event.data.object.customer = "cus_foreign";
    } else {
      event.created = fixture.provider.wallObservedAtSeconds + 1;
    }
  }
  fixture.evidence.records.snapshots = [...fixture.evidence.records.snapshots, action];
  expect(() => assertSandboxNativeInvoiceRecovery(fixture)).toThrow();
});
