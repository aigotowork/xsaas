/** @aiPurpose Accept rebate receipt concurrency, provider pinning and stale writes against actual D1. */
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { createPromotionReferralPaymentRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { ReferralPaymentAward, ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";

describe("referral payment D1 decisions", () => {
  test("racing same-source decisions create one recoverable receipt", async () => {
    const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
    const receipt = fixture();
    const created = await Promise.all([1, 2, 3].map(() => store.saveReceipt({ receipt, expectedVersion: null })));
    expect(created.filter(Boolean)).toHaveLength(1);
    expect(await store.getReceipt({ identity: receipt.identity })).toEqual(receipt);
    expect(await store.getRequestKey({ identity: receipt.identity })).toMatch(/^referral-payment:/);
    expect(await store.listDue({ now: receipt.updatedAt + 60001 })).toContainEqual(receipt);
  });

  test("a concurrent second provider scope cannot establish another award for the same enrollment", async () => {
    const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
    const first = fixture();
    const second = { ...first, identity: crypto.randomUUID(), canonicalPaymentId: crypto.randomUUID(),
      enrollment: { ...first.enrollment, providerScope: { ...first.enrollment.providerScope, accountId: "second-account" } } };
    const created = await Promise.all([
      store.saveReceipt({ receipt: first, expectedVersion: null }), store.saveReceipt({ receipt: second, expectedVersion: null }),
    ]);
    expect(created.filter(Boolean)).toHaveLength(1);
    const receipts = await store.listReceipts({ enrollmentId: first.enrollment.enrollmentId });
    expect(receipts).toHaveLength(1);
    expect(await store.getProviderScope({ enrollmentId: first.enrollment.enrollmentId })).toEqual(receipts[0].enrollment.providerScope);
  });

  test("stale CAS cannot replace a linked original reward or refund high-water", async () => {
    const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
    const original = fixture();
    expect(await store.saveReceipt({ receipt: original, expectedVersion: null })).toBe(true);
    const linked = { ...original, rewardId: "original-reward", version: 2, updatedAt: original.updatedAt + 1 };
    expect(await store.saveReceipt({ receipt: linked, expectedVersion: 1 })).toBe(true);
    expect(await store.saveReceipt({ receipt: { ...original, version: 2 }, expectedVersion: 1 })).toBe(false);
    expect(await store.getReceipt({ identity: original.identity })).toEqual(linked);
  });
});

function fixture(): ReferralPaymentReceipt {
  const identity = crypto.randomUUID();
  const award: ReferralPaymentAward = { identity, canonicalPaymentId: identity, ordinal: 1, evidenceId: "evidence",
    originalEligibleMinor: 1000, refundedEligibleMinor: 0, originalQuantity: 10, retainedQuantity: 10, revokeQuantity: 0,
    terms: { packageRef: { id: "package", revision: 1 }, quantity: 10, budgetUnits: 10, delaySeconds: 1 }, availableAt: 1000 };
  return { identity, canonicalPaymentId: identity, enrollment: {
    enrollmentId: crypto.randomUUID(), campaignId: crypto.randomUUID(), campaignRevision: 1, ruleKey: "rule",
    buyerUserId: crypto.randomUUID(), buyerWorkspaceId: crypto.randomUUID(), target: { userId: crypto.randomUUID(), workspaceId: crypto.randomUUID() },
    registeredAt: 0, startsAt: 0, paymentsUntil: 10000, providerScope: { provider: "stripe", accountId: "test-account", mode: "test" },
    rule: { firstPayments: 2, paymentWindowSeconds: 10, waitingSeconds: 1, combinesWithDiscount: true,
      productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio", packageRef: { id: "package", revision: 1 },
        currency: "usd", quantityNumerator: 1, minorDenominator: 100, maximumQuantity: 10, budgetUnitsPerQuantity: 1 } },
  }, decision: { status: "waiting", award }, originalAward: award, cumulativeRevokeQuantity: 0,
    rewardId: null, admissionFailure: null, admissionAttempted: true, reversalStatus: "none", version: 1, createdAt: Date.now(), updatedAt: Date.now() };
}
