import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Real-D1 SOURCE for original native recovery, exact commands and rollback; no real provider calls. */
import { env } from "cloudflare:workers";
import { eq, and } from "drizzle-orm";
import { expect, test } from "vitest";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts, billingCommerceRequestTable as requests, billingEventTable as events } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { getCheckoutRecovery, inspectCheckoutRecovery, recoverCheckoutLink } from "@xsaas/saas-server/modules/billing/commerce/recovery/service.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { createUnknownCheckoutFixture } from "@xsaas/app/tests/fixtures/checkout-operations.ts";

test("D1 unknown original submission is inspected and linked atomically with one command and audit", async () => {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  expect(await getCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ link: "unlinked", paymentFacts: { phase: "no_facts" } });
  expect(await inspectCheckoutRecovery({ input: f.lookup, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ resolution: "verified_original", coverage: "complete" });
  await recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) });
  await checkLinked(f);
  expect(await financialRows(f)).toEqual([]);
  expect(f.createCalls()).toBe(1);
  expect(await commandRows(f)).toHaveLength(1);
  expect(await auditRows(f)).toHaveLength(1);
});

test("D1 concurrent original-key commands converge and a discarded successful reply replays offline", async () => {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  const results = await Promise.all([recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) }),
  recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) })]);
  expect(results.map((result) => result.sessionId)).toEqual([f.checkout.sessionId, f.checkout.sessionId]);
  f.recoveryProvider.retrieveSession = async () => {
    throw new Error("provider_unavailable_after_commit");
  };
  expect(await recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) })).toMatchObject({ replayed: true });
  await expect(recoverCheckoutLink({ input: { ...f.command, reason: "changed" }, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow("checkout_recovery_request_conflict");
  expect(await commandRows(f)).toHaveLength(1);
  expect(await auditRows(f)).toHaveLength(1);
  await checkLinked(f);
});

test("D1 last admission failure rolls back purchase, successful receipt and audit before original retry", async () => {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  const trigger = `checkout_recovery_failure_${crypto.randomUUID().replaceAll("-", "_")}`;
  await env.D1_DB.prepare(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON promotion_checkout_admission
    WHEN NEW.admissionId = '${f.admission.admissionId.replaceAll("'", "''")}' BEGIN SELECT RAISE(ABORT, 'synthetic_recovery_failure'); END`).run();
  try {
    await expect(recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
    expect(await f.db.select().from(purchases).where(eq(purchases.id, f.row.id))).toEqual([f.row]);
    expect(await commandRows(f)).toEqual([]);
    expect(await auditRows(f)).toEqual([]);
    expect(await financialRows(f)).toEqual([]);
  } finally {
    await env.D1_DB.prepare(`DROP TRIGGER ${trigger}`).run();
  }
  await recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) });
  await checkLinked(f);
});

test("D1 a competing admission link after provider proof cannot leave a successful purchase or command", async () => {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  const read = f.recoveryProvider.listLines;
  f.recoveryProvider.listLines = async (input) => {
    const result = await read(input);
    await f.db.update(admissions).set({ providerObjectId: "cs_conflicting_original" }).where(eq(admissions.admissionId, f.admission.admissionId));
    return result;
  };
  await expect(recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow();
  expect(await f.db.select().from(purchases).where(eq(purchases.id, f.row.id))).toEqual([f.row]);
  expect(await commandRows(f)).toEqual([]);
  expect(await auditRows(f)).toEqual([]);
  expect(await financialRows(f)).toEqual([]);
});

test("D1 saved admission-only identity is recovered after expiry without recreating or marking canceled", async () => {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  await f.db.update(admissions).set({ providerObjectId: f.checkout.sessionId }).where(eq(admissions.admissionId, f.admission.admissionId));
  f.sessions[0].status = "expired";
  f.sessions[0].url = null;
  await recoverCheckoutLink({ input: f.command, actorId: f.staffId, runtime: createTestBillingRuntime(f.runtime) });
  await checkLinked(f);
  expect((await f.db.select().from(purchases).where(eq(purchases.id, f.row.id)))[0]).toMatchObject({ checkoutUrl: null, status: "pending", cancelAt: null });
  expect(f.lists).toEqual([]);
  expect(f.createCalls()).toBe(1);
  expect(await financialRows(f)).toEqual([]);
});

function commandRows(f: Awaited<ReturnType<typeof createUnknownCheckoutFixture>>) {
  return f.db.select().from(requests).where(and(eq(requests.scopeKey, "checkout-link-recovery"), eq(requests.requestKey, canonical([f.staffId, f.command.requestKey]))));
}
function auditRows(f: Awaited<ReturnType<typeof createUnknownCheckoutFixture>>) {
  return f.db.select().from(events).where(eq(events.correlationId, f.row.id));
}
function financialRows(f: Awaited<ReturnType<typeof createUnknownCheckoutFixture>>) {
  return f.db.select().from(facts).where(eq(facts.purchaseId, f.row.id));
}
async function checkLinked(f: Awaited<ReturnType<typeof createUnknownCheckoutFixture>>) {
  expect((await f.db.select().from(purchases).where(eq(purchases.id, f.row.id)))[0].checkoutSessionId).toBe(f.checkout.sessionId);
  expect((await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId)))[0].providerObjectId).toBe(f.checkout.sessionId);
}
