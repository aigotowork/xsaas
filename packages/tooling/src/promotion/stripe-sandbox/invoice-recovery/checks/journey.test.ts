/** @aiPurpose Check signed runner transport, original-event replay and owned cleanup using synthetic provider responses. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { readSandboxThirdInvoice } from "../provider";
import { runSandboxInvoiceRecovery } from "../journey";
import { readSandboxRenewalEnvelope } from "../../subscription-renewal/overlay";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import type { ReferralSandboxEvidence } from "../../referral-payments/evidence";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { paidCheckpoint, nativeThirdFixture, normalized } from "./native.fixture.ts";
vi.mock("server-only", () => ({}));

test("the existing runner composition signs native authority, replays original events, recovers and cleans only owned resources", async () => {
  const fixture = await nativeThirdFixture({ experiment: "decline" });
  const { scope } = fixture.plan;
  await writeFile(join(fixture.transport.directory, "p3-plan.json"), JSON.stringify(fixture.plan), { mode: 0o600 });
  const authority = { runId: scope.runId, accountId: scope.accountId, capability: "a".repeat(64) };
  const nativeStages: string[] = [];
  const replayIds: string[] = [];
  let retainedPaid: ReturnType<typeof paidCheckpoint> | undefined;
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    if (url.pathname === "/api/stripe/webhook") {
      const event = fixture.transport.stripe.webhooks.constructEvent(String(init.body),
        new Headers(init.headers).get("stripe-signature")!, "whsec_source_fixture");
      replayIds.push(event.id);
      return new Response(null, { status: 200 });
    }
    expect(url.pathname).toBe("/__promotion_sandbox_renewal");
    const envelope = await readSandboxRenewalEnvelope({ body: String(init.body), authority });
    if (!("kind" in envelope)) {
      throw new Error("p3_discriminant_required");
    }
    nativeStages.push(envelope.stage);
    const provider = await readSandboxThirdInvoice(fixture.transport);
    // Replays read the original persisted intake; wall-clock observation must not recreate its event or fact timestamps.
    const checkpoint = envelope.stage === "paid"
      ? (retainedPaid ??= paidCheckpoint({ fixture, provider })) : fixture.evidence;
    return Response.json({ checkpoint, duplicate: checkpoint });
  });
  const delivery = vi.fn(async (eventId: string) => ({ eventId, source: "synthetic_listener_fixture", forwardStatuses: [200] }));
  const result = await runSandboxInvoiceRecovery({ stripe: fixture.transport.stripe, original: {
    scope, advance: fixture.accepted.advance, renewalInvoiceId: fixture.accepted.invoice.id, enrollmentId: fixture.baseline.scope.enrollmentId,
    campaignId: fixture.baseline.scope.campaignId, campaignRevision: fixture.baseline.scope.campaignRevision,
    ruleKey: fixture.baseline.scope.ruleKey, referrerUserId: fixture.baseline.scope.referrerUserId,
    referrerWorkspaceId: fixture.baseline.scope.referrerWorkspaceId }, accepted: fixture.accepted, baseline: fixture.baseline,
    experiment: "decline", authority, directory: fixture.transport.directory, baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture",
    waitFor: async (operation) => { expect(await operation()).toBe(true); }, verifyOriginalDelivery: delivery });
  expect(result).toBeDefined();
  expect(nativeStages).toEqual(["unsettled", "unsettled", "paid", "paid"]);
  expect(replayIds).toEqual(["evt_third_failed", "evt_third_failed", "evt_third_paid", "evt_third_failed", "evt_third_paid", "evt_third_failed"]);
  expect(delivery).toHaveBeenCalledTimes(2);
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/pay"))).toHaveLength(1);
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/detach"))).toHaveLength(2);
});

test.each([false, true])("authentication runner retains both originals through paid and late replay reverse observations=%s", async (reverse) => {
  const fixture = await nativeThirdFixture({ experiment: "authentication", dualAuthentication: true });
  if (reverse) {
    const rows = fixture.evidence.records.snapshots.slice(fixture.baseline.records.snapshots.length);
    fixture.evidence.records.snapshots = [...fixture.baseline.records.snapshots, ...rows.reverse()];
  }
  const { scope } = fixture.plan;
  await writeFile(join(fixture.transport.directory, "p3-plan.json"), JSON.stringify(fixture.plan), { mode: 0o600 });
  const authority = { runId: scope.runId, accountId: scope.accountId, capability: "a".repeat(64) };
  let checkpoint = structuredClone(fixture.evidence);
  let retainedPaid: ReferralSandboxEvidence | undefined;
  const nativeStages: string[] = [];
  const replayIds: string[] = [];
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    const provider = await readSandboxThirdInvoice(fixture.transport);
    if (url.pathname === "/api/stripe/webhook") {
      const event = fixture.transport.stripe.webhooks.constructEvent(String(init.body),
        new Headers(init.headers).get("stripe-signature")!, "whsec_source_fixture");
      const original = fixture.transport.originals.find((item) => item.id === event.id)!;
      expect(event.data).toEqual(original.data);
      expect(event.created).toBe(original.created);
      expect(event.api_version).toBe(original.api_version);
      replayIds.push(event.id);
      const snapshot = normalized({ fixture, provider, stage: event.type === "invoice.paid" ? "paid" : "unsettled", event });
      checkpoint.records.snapshots = [...checkpoint.records.snapshots, { paymentId: snapshot.paymentId, snapshot }];
      if (event.type === "invoice.paid") {
        checkpoint.records.paymentFacts = checkpoint.records.paymentFacts.map((row) => row.eventId === event.id
          ? { ...row, processedAt: Number(row.processedAt) + 1 } : row);
      }
      return new Response(null, { status: 200 });
    }
    expect(url.pathname).toBe("/__promotion_sandbox_renewal");
    const envelope = await readSandboxRenewalEnvelope({ body: String(init.body), authority });
    if (!("kind" in envelope)) {
      throw new Error("p3_discriminant_required");
    }
    nativeStages.push(envelope.stage);
    if (envelope.stage === "paid" && !retainedPaid) {
      fixture.evidence = checkpoint;
      checkpoint = paidCheckpoint({ fixture, provider });
      retainedPaid = structuredClone(checkpoint);
    }
    return Response.json({ checkpoint, duplicate: structuredClone(checkpoint) });
  });
  const delivery = vi.fn(async (eventId: string) => ({ eventId, source: "synthetic_listener_fixture", forwardStatuses: [200] }));
  const result = await runSandboxInvoiceRecovery({ stripe: fixture.transport.stripe, original: {
    scope, advance: fixture.accepted.advance, renewalInvoiceId: fixture.accepted.invoice.id, enrollmentId: fixture.baseline.scope.enrollmentId,
    campaignId: fixture.baseline.scope.campaignId, campaignRevision: fixture.baseline.scope.campaignRevision,
    ruleKey: fixture.baseline.scope.ruleKey, referrerUserId: fixture.baseline.scope.referrerUserId,
    referrerWorkspaceId: fixture.baseline.scope.referrerWorkspaceId }, accepted: fixture.accepted, baseline: fixture.baseline,
    experiment: "authentication", authority, directory: fixture.transport.directory, baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture",
    waitFor: async (operation) => { expect(await operation()).toBe(true); }, verifyOriginalDelivery: delivery });
  expect(result).toMatchObject({ completedScaChallenge: false, wallClockSchedulerAccepted: false });
  expect(nativeStages).toEqual(["unsettled", "unsettled", "paid", "paid"]);
  expect(replayIds).toEqual(["evt_third_failed", "evt_third_action", "evt_third_failed", "evt_third_action",
    "evt_third_paid", "evt_third_failed", "evt_third_action", "evt_third_paid"]);
  expect(delivery.mock.calls.map(([id]) => id)).toEqual(["evt_third_failed", "evt_third_action", "evt_third_paid"]);
  expect(checkpoint.records.events).toEqual(retainedPaid!.records.events);
  const retained = retainedPaid!.records.paymentFacts.at(-1)!;
  expect(checkpoint.records.paymentFacts).toEqual([...retainedPaid!.records.paymentFacts.slice(0, -1), { ...retained, processedAt: Number(retained.processedAt) + 2 }]);
  for (const collection of ["sources", "fulfillments", "grants", "buckets", "ledger"] as const) {
    expect(checkpoint.records[collection]).toEqual(fixture.baseline.records[collection]);
  }
  const snapshots = checkpoint.records.snapshots.filter((row) => row.paymentId === checkpoint.records.snapshots.at(-1)!.paymentId)
    .map((row) => row.snapshot as TrustedPaymentSnapshot);
  expect(mergePaymentSnapshots({ snapshots, complete: true })).toMatchObject({ state: "paid", eligibleCashMinor: scope.amountMinor });
  expect(snapshots.filter((snapshot) => snapshot.eventId !== "evt_third_paid" && snapshot.cashPaidMinor === scope.amountMinor))
    .toEqual(expect.arrayContaining([expect.objectContaining({ state: "failed", paidAt: null, eligibleCashMinor: null }),
      expect.objectContaining({ state: "pending", paidAt: null, eligibleCashMinor: null })]));
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/pay"))).toHaveLength(1);
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/detach"))).toHaveLength(2);
});

test.each(["foreign_companion", "duplicate_action", "extra_failure", "duplicate_identity"])("authentication runner refuses %s before native calls or payment", async (kind) => {
  const fixture = await nativeThirdFixture({ experiment: "authentication", dualAuthentication: true });
  const failed = fixture.transport.originals.find((event) => event.type === "invoice.payment_failed")!;
  const action = fixture.transport.originals.find((event) => event.type === "invoice.payment_action_required")!;
  if (kind === "foreign_companion" && failed.data.object.object === "invoice") {
    failed.data.object.customer = "cus_foreign";
  } else if (kind === "duplicate_action") {
    fixture.transport.originals.push({ ...action, id: "evt_another_action" });
  } else if (kind === "extra_failure") {
    fixture.transport.originals.push({ ...failed, id: "evt_another_failure" });
  } else {
    failed.id = action.id;
  }
  await writeFile(join(fixture.transport.directory, "p3-plan.json"), JSON.stringify(fixture.plan), { mode: 0o600 });
  const { scope } = fixture.plan;
  const send = vi.fn();
  const delivery = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(runSandboxInvoiceRecovery({ stripe: fixture.transport.stripe, original: {
    scope, advance: fixture.accepted.advance, renewalInvoiceId: fixture.accepted.invoice.id, enrollmentId: fixture.baseline.scope.enrollmentId,
    campaignId: fixture.baseline.scope.campaignId, campaignRevision: fixture.baseline.scope.campaignRevision,
    ruleKey: fixture.baseline.scope.ruleKey, referrerUserId: fixture.baseline.scope.referrerUserId,
    referrerWorkspaceId: fixture.baseline.scope.referrerWorkspaceId }, accepted: fixture.accepted, baseline: fixture.baseline,
    experiment: "authentication", authority: { runId: scope.runId, accountId: scope.accountId, capability: "a".repeat(64) },
    directory: fixture.transport.directory, baseUrl: new URL("http://localhost"), secret: "whsec_source_fixture",
    waitFor: async (operation) => { expect(await operation()).toBe(true); }, verifyOriginalDelivery: delivery })).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  expect(delivery).not.toHaveBeenCalled();
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/pay"))).toHaveLength(0);
  expect(fixture.transport.writes.filter((write) => write.path.endsWith("/detach"))).toHaveLength(1);
});
