/** @aiPurpose Execute generated receipt/pin SQL in SQLite before the coordinated D1 window. */
import { drizzle } from "drizzle-orm/d1";
import { promotionClaimTable, promotionRewardTable, promotionReferralPaymentTable, promotionReferralPaymentScopeTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { billingCommerceRequestTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { createSqliteD1 } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { describe, expect, it, vi } from "vitest";
import type { ReferralPaymentAward, ReferralPaymentReceipt } from "./contracts";

vi.mock("server-only", () => ({}));

import { createPromotionReferralPaymentRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

describe("rebate SQL adapter", () => {
  it("gates competing scope inserts and rejects stale JSON receipt replacement", async () => {
    const { sqlite, database } = createSqliteD1({ tables: [promotionClaimTable, promotionRewardTable,
      promotionReferralPaymentTable, promotionReferralPaymentScopeTable, billingCommerceRequestTable] });
    const db = drizzle(database.withSession("first-primary"));
    try {
      const store = createPromotionReferralPaymentRepo({ database: database.withSession("first-primary") });
      const original = receipt();
      const uncertain: ReferralPaymentReceipt = { ...original, identity: "review-only", originalAward: null,
        decision: { status: "review", code: "incomplete_history" }, enrollment: { ...original.enrollment, enrollmentId: "review-only" } };
      expect(await store.saveReceipt({ receipt: uncertain, expectedVersion: null })).toBe(true);
      expect(await store.getProviderScope({ enrollmentId: "review-only" })).toBeNull();
      expect(await store.saveReceipt({ receipt: original, expectedVersion: null })).toBe(true);
      expect(await store.getReceipt({ identity: original.identity })).toEqual(original);
      const differentScope = { ...original, identity: "another-payment", canonicalPaymentId: "another-payment",
        enrollment: { ...original.enrollment, providerScope: { ...original.enrollment.providerScope, accountId: "other-account" } } };
      expect(await store.saveReceipt({ receipt: differentScope, expectedVersion: null })).toBe(false);
      expect(await store.listReceipts({ enrollmentId: original.enrollment.enrollmentId })).toHaveLength(1);
      const changed = { ...original, rewardId: "original-reward", version: 2 };
      expect(await store.saveReceipt({ receipt: changed, expectedVersion: 1 })).toBe(true);
      expect(await store.saveReceipt({ receipt: { ...original, version: 2 }, expectedVersion: 1 })).toBe(false);
      expect(await store.getReceipt({ identity: original.identity })).toEqual(changed);
      expect(await store.getProviderScope({ enrollmentId: original.enrollment.enrollmentId })).toEqual(original.enrollment.providerScope);
      expect(await store.findAward({ identity: original.identity })).toBeNull();
      const requestKey = await store.getRequestKey({ identity: original.identity });
      const claim = await db.insert(promotionClaimTable).values({ campaignId: original.enrollment.campaignId,
        campaignRevision: 1, ruleKey: original.enrollment.ruleKey, actorUserId: original.enrollment.buyerUserId,
        targetUserId: original.enrollment.target.userId, workspaceId: original.enrollment.target.workspaceId,
        sourceKind: "payment", sourceId: original.canonicalPaymentId, periodKey: "payment", admissionKey: "original",
        requestKey, parameters: "{}", budgetUnits: 10, createdAt: 1 }).returning().get();
      const reward = await db.insert(promotionRewardTable).values({ claimId: claim.claimId, campaignId: claim.campaignId,
        campaignRevision: 1, ruleKey: claim.ruleKey, sourceKind: claim.sourceKind, sourceId: claim.sourceId,
        targetUserId: claim.targetUserId, workspaceId: claim.workspaceId, packageId: "package", packageRevision: 1,
        quantity: 10, budgetUnits: 10, startsAt: 1000, expiresAt: null, occurrence: 0, status: "pending", fulfillmentIds: [],
        attemptCount: 0, nextAttemptAt: 1000, createdAt: 1, updatedAt: 1 }).returning().get();
      expect(await store.findAward({ identity: original.identity })).toEqual({ rewardId: reward.rewardId });

    } finally {
      sqlite.close();
    }
  });
});

function receipt(): ReferralPaymentReceipt {
  const award: ReferralPaymentAward = { identity: "payment-receipt", canonicalPaymentId: "payment", ordinal: 1, evidenceId: "evidence",
    originalEligibleMinor: 1000, refundedEligibleMinor: 0, originalQuantity: 10, retainedQuantity: 10, revokeQuantity: 0,
    terms: { packageRef: { id: "package", revision: 1 }, quantity: 10, budgetUnits: 10, delaySeconds: 1 }, availableAt: 1000 };
  return { identity: "payment-receipt", canonicalPaymentId: "payment", version: 1, createdAt: 1, updatedAt: 1,
    rewardId: null, originalAward: award, cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: true, reversalStatus: "none",
    decision: { status: "waiting", award }, enrollment: {
      enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule", buyerUserId: "buyer", buyerWorkspaceId: "personal",
      target: { userId: "referrer", workspaceId: "referrer-personal" }, registeredAt: 0, startsAt: 0, paymentsUntil: 10000,
      providerScope: { provider: "stripe", accountId: "account", mode: "test" }, rule: {
        firstPayments: 1, paymentWindowSeconds: 10, waitingSeconds: 1, combinesWithDiscount: true,
        productRefs: [{ id: "product", revision: 1 }], reward: { kind: "amount_ratio", packageRef: { id: "package", revision: 1 },
          currency: "usd", quantityNumerator: 1, minorDenominator: 100, maximumQuantity: 10, budgetUnitsPerQuantity: 1 },
      },
    } };
}
