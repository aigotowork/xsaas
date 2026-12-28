import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Real-D1 source coverage for original native purchase/admission association recovery; provider creation is injected. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { createCheckoutLinkFixture, saveCheckoutLinkPurchase } from "@xsaas/app/tests/fixtures/checkout-link-recovery.ts";

test.each([true, false])("D1 rolls back both links and retries the original provider command after admission failure (discount=%s)", async (discounted) => {
  const f = await createCheckoutLinkFixture({ database: env.D1_DB, discounted });
  const trigger = `checkout_link_failure_${crypto.randomUUID().replaceAll("-", "_")}`;
  const admissionId = f.admission.admissionId.replaceAll("'", "''");
  await env.D1_DB.prepare(`CREATE TRIGGER ${trigger} BEFORE UPDATE OF providerObjectId ON promotion_checkout_admission
    WHEN NEW.admissionId = '${admissionId}' BEGIN SELECT RAISE(ABORT, 'synthetic_admission_link_failure'); END`).run();
  try {
    await expect(startCheckout({ ...f.input, runtime: createTestBillingRuntime(f.runtime) })).rejects.toThrow("synthetic_admission_link_failure");
    expect(await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId))).toEqual([f.admission]);
    expect(await purchaseRows(f)).toEqual([expect.objectContaining({ checkoutSessionId: null })]);
  } finally {
    await env.D1_DB.prepare(`DROP TRIGGER ${trigger}`).run();
  }
  const [saved] = await purchaseRows(f);
  // Keep every provider operation on this injected port even if replay regresses.
  const runtime = { ...f.replayRuntime, provider: f.provider };
  const result = await startCheckout({ ...f.input, runtime: createTestBillingRuntime(runtime) });
  expect(result).toMatchObject({ url: f.checkout.url, purchase: { id: saved.id, target: f.input.target,
    checkoutSessionId: f.checkout.sessionId, discountSnapshot: f.admission.snapshot, binding: f.binding } });
  expect(await startCheckout({ ...f.input, runtime: createTestBillingRuntime(runtime) })).toEqual(result);
  expect(await purchaseRows(f)).toEqual([expect.objectContaining({ id: saved.id, checkoutSessionId: f.checkout.sessionId })]);
  expect(await f.db.select().from(admissions).where(eq(admissions.scopeKey, f.admission.scopeKey)))
    .toEqual([{ ...f.admission, providerObjectId: f.checkout.sessionId }]);
  expect(f.calls).toEqual([expect.objectContaining({ purchase: expect.objectContaining({ id: saved.id }), returnUrl: f.input.returnUrl,
    idempotencyKey: `billing-purchase:${saved.id}` }), expect.objectContaining({ idempotencyKey: `billing-purchase:${saved.id}` })]);
});

test("D1 refuses an original admission linked elsewhere or changed parameters without overwriting identities", async () => {
  const f = await createCheckoutLinkFixture({ database: env.D1_DB });
  const saved = await saveCheckoutLinkPurchase({ fixture: f });
  const runtime = { ...f.replayRuntime, provider: f.provider };
  await expect(startCheckout({ ...f.input, quantity: f.input.quantity + 1, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("request_conflict");
  expect(await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId))).toEqual([f.admission]);
  await f.db.update(admissions).set({ providerObjectId: "cs_conflicting" }).where(eq(admissions.admissionId, f.admission.admissionId));
  await expect(startCheckout({ ...f.input, runtime: createTestBillingRuntime(runtime) })).rejects.toThrow("discount_provider_link_conflict");
  expect(await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId)))
    .toEqual([{ ...f.admission, providerObjectId: "cs_conflicting" }]);
  expect(await purchaseRows(f)).toEqual([saved]);
  expect(f.calls).toEqual([]);
});

test("D1 historical purchase without an admission retains its saved Session", async () => {
  const f = await createCheckoutLinkFixture({ database: env.D1_DB });
  await f.db.delete(admissions).where(eq(admissions.admissionId, f.admission.admissionId));
  const saved = await saveCheckoutLinkPurchase({ fixture: f });
  expect(await startCheckout({ ...f.input, runtime: createTestBillingRuntime({ ...f.replayRuntime, provider: f.provider }) }))
    .toMatchObject({ purchase: { id: saved.id, checkoutSessionId: saved.checkoutSessionId }, url: saved.checkoutUrl });
  expect(await f.db.select().from(admissions).where(eq(admissions.scopeKey, f.admission.scopeKey))).toEqual([]);
  expect(f.calls).toEqual([]);
});

function purchaseRows(f: Awaited<ReturnType<typeof createCheckoutLinkFixture>>) {
  return f.db.select().from(purchases).where(and(eq(purchases.scopeKey, f.admission.scopeKey), eq(purchases.requestKey, f.input.requestKey)));
}
