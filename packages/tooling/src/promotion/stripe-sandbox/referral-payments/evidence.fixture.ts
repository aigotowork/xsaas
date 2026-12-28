/** @aiPurpose Build synthetic native purchase, award and refund checkpoints for the referral evidence rejection cases. */
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralPaymentEnrollment, ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { referralPaymentIdentity, selectReferralPayment } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import type { ReferralSandboxEvidence, ReferralSandboxRow, ReferralSandboxScope } from "./evidence";

export const SCOPE: ReferralSandboxScope = {
  runId: "run_synthetic_1", accountId: "acct_test_1", mode: "test", purchaseId: "bp_test_1",
  canonicalPaymentId: JSON.stringify(["stripe", "acct_test_1", "test", "payment_intent", "pi_test_1"]),
  originalEventId: "evt_original_1", buyerUserId: "user_buyer", buyerWorkspaceId: "team_buyer",
  referrerUserId: "user_referrer", referrerWorkspaceId: "team_referrer", enrollmentId: "enrollment_1",
  campaignId: "campaign_1", campaignRevision: 1, ruleKey: "rebate",
};

/** @aiUsage Build detached synthetic rows with a waiting reward and no reward grants. */
export function pendingEvidence(): ReferralSandboxEvidence {
  const rule = {
    firstPayments: 1, paymentWindowSeconds: 90 * 86_400, waitingSeconds: 7 * 86_400, combinesWithDiscount: true,
    productRefs: [{ id: "product", revision: 1 }],
    reward: { kind: "amount_ratio" as const, packageRef: { id: "referral_credits", revision: 1 }, currency: "usd",
      quantityNumerator: 1, minorDenominator: 100, maximumQuantity: 100, budgetUnitsPerQuantity: 1 },
  };
  const terms: CampaignTerms = { name: "synthetic", startsAt: 0, endsAt: 100_000_000,
    limits: { campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 10 },
    rules: [{ key: SCOPE.ruleKey, kind: "referral_payment", combinesWithReferral: true,
      conditions: { verifiedOnly: true, personalOnly: true }, referralPayment: rule }] };
  const enrollment: ReferralPaymentEnrollment = {
    enrollmentId: SCOPE.enrollmentId, campaignId: SCOPE.campaignId, campaignRevision: SCOPE.campaignRevision,
    ruleKey: SCOPE.ruleKey, buyerUserId: SCOPE.buyerUserId, buyerWorkspaceId: SCOPE.buyerWorkspaceId,
    registeredAt: 500, target: { userId: SCOPE.referrerUserId, workspaceId: SCOPE.referrerWorkspaceId },
    startsAt: 1_000, paymentsUntil: 1_000 + rule.paymentWindowSeconds * 1_000,
    providerScope: { provider: "stripe", accountId: SCOPE.accountId, mode: "test" }, rule,
  };
  const snapshot = {
    provider: "stripe" as const, accountId: SCOPE.accountId, mode: "test" as const,
    paymentId: SCOPE.canonicalPaymentId, eventId: SCOPE.originalEventId, eventCreatedAt: 2_000, observedAt: 2_500,
    source: "native_checkout" as const, purchaseId: SCOPE.purchaseId, productRefs: [{ id: "product", revision: 1 }],
    target: { workspaceId: SCOPE.buyerWorkspaceId }, buyerId: SCOPE.buyerUserId, customerId: "cus_test_1", subscriptionId: null,
    checkoutSessionId: "cs_test_1", invoiceId: null, paymentIntentIds: ["pi_test_1"], chargeIds: ["ch_test_1"], state: "paid" as const,
    paidAt: 2_000, currency: "USD", grossMinor: 1_000, discountMinor: 0, taxMinor: 0, totalMinor: 1_000,
    creditMinor: 0, cashPaidMinor: 1_000, eligibleCashMinor: 1_000, refundedMinor: 0, eligibleRefundedMinor: 0,
    refundAllocation: "none" as const, disputed: false, disputeIds: [], lines: [], discounts: [], discountAllowsReferral: true,
    refunds: [], completeness: "complete" as const, reviewReasons: [],
  };
  const payment = {
    provider: "stripe" as const, accountId: SCOPE.accountId, mode: "test" as const,
    canonicalPaymentId: SCOPE.canonicalPaymentId, buyerUserId: SCOPE.buyerUserId, workspaceId: SCOPE.buyerWorkspaceId,
    productRefs: snapshot.productRefs, currency: "usd", eligibleCashMinor: 1_000, refundedEligibleMinor: 0,
    hasDiscount: false, discountAllowsReferral: true, paidAt: 2_000, status: "paid" as const,
    completeness: "complete" as const, evidenceId: JSON.stringify([SCOPE.canonicalPaymentId, SCOPE.originalEventId]),
  };
  const decision = selectReferralPayment({ enrollment, canonicalPaymentId: SCOPE.canonicalPaymentId,
    history: { complete: true, payments: [payment] }, now: 3_000 });
  if (decision.status !== "waiting") {
    throw new Error("synthetic_payment_not_waiting");
  }
  const receipt: ReferralPaymentReceipt = {
    identity: referralPaymentIdentity({ enrollment, canonicalPaymentId: SCOPE.canonicalPaymentId }), enrollment,
    canonicalPaymentId: SCOPE.canonicalPaymentId, decision, originalAward: decision.award, cumulativeRevokeQuantity: 0,
    admissionFailure: null, admissionAttempted: true, rewardId: "reward_rebate", reversalStatus: "none",
    createdAt: 3_000, updatedAt: 3_000, version: 1,
  };
  const registration = {
    registrationId: "registration_1", userId: SCOPE.buyerUserId, method: "password", registeredAt: 500,
    verifiedAt: 1_000, personalWorkspaceId: SCOPE.buyerWorkspaceId, referrerUserId: SCOPE.referrerUserId,
    referrerWorkspaceId: SCOPE.referrerWorkspaceId, referralCode: "CODE-1", offersJson: [{ campaignId: SCOPE.campaignId,
      campaignRevision: SCOPE.campaignRevision, ruleKey: SCOPE.ruleKey, terms }], processedAt: 1_100, lastAttemptAt: 1_100,
  };
  const workspace = ({ id, owner }: { id: string; owner: string }) => ({ id, personalOwnerId: owner });
  const history = { id: "history_1", provider: "stripe", accountId: SCOPE.accountId, providerMode: "test",
    buyerId: SCOPE.buyerUserId, customerIds: ["cus_test_1"], customerIndex: 1, scanId: "scan_1", stage: "complete",
    cursor: null, startedAt: 1_000, completeThrough: 10_000, reviewReason: null, updatedAt: 3_000 };
  const purchase = { id: SCOPE.purchaseId, scopeKey: JSON.stringify([SCOPE.buyerWorkspaceId, null, null]),
    workspaceId: SCOPE.buyerWorkspaceId, resourceKind: null, resourceId: null, actorId: SCOPE.buyerUserId,
    provider: "stripe", accountId: SCOPE.accountId, providerMode: "test", status: "paid",
    productId: "product", productRevision: 1, quantity: 1,
    bindingSnapshot: { provider: "stripe", accountId: SCOPE.accountId, mode: "test", productRef: { id: "product", revision: 1 },
      productId: "prod_remote_1", priceId: "price_test_1", verifiedPrice: {} },
    checkoutSessionId: "cs_test_1", customerId: "cus_test_1" };
  const purchasedGrant = { grantId: "grant_purchase", scopeKey: purchase.scopeKey, workspaceId: SCOPE.buyerWorkspaceId,
    resourceKind: null, resourceId: null, sourceRecordId: "source_purchase", sourceKey: "purchase-effect",
    sourceKind: "purchase", sourceId: SCOPE.purchaseId, effectId: "purchase-credit", packageId: "purchased_credits",
    packageRevision: 1, kind: "credit", definitionId: "wallet", definitionRevision: 1, unit: "token", amount: 20,
    mode: "add", startsAt: 1_000, expiresAt: null, periodStart: null, periodEnd: null, revokedAt: null, version: 0, createdAt: 2_000 };
  const bucket = { bucketId: "bucket_purchase", scopeKey: purchase.scopeKey, workspaceId: SCOPE.buyerWorkspaceId,
    resourceKind: null, resourceId: null, balanceId: "balance_purchase", grantId: purchasedGrant.grantId,
    kind: "credit", definitionId: "wallet", definitionRevision: 1, unit: "token", available: 20,
    held: 0, consumed: 0, expired: 0, reversed: 0, startsAt: 1_000, expiresAt: null,
    periodStart: null, periodEnd: null, revoked: 0, version: 0, createdAt: 2_000 };
  const purchaseEvent = { sequence: 1, eventId: "event_purchase", scopeKey: purchase.scopeKey, workspaceId: SCOPE.buyerWorkspaceId,
    resourceKind: null, resourceId: null, requestKey: "payment:paid", type: "credits.granted", operationId: null,
    grantId: purchasedGrant.grantId, actorKind: "provider", actorId: SCOPE.accountId, reason: "confirmed_payment",
    correlationId: SCOPE.purchaseId, sourceKey: purchasedGrant.sourceKey, sourceId: SCOPE.purchaseId,
    packageId: purchasedGrant.packageId, packageRevision: 1, meterId: null, meterRevision: null, fulfillmentId: null,
    change: { kind: "grant", action: "issued", definition: { id: "wallet", revision: 1 }, unit: "token", amount: 20 },
    occurredAt: 2_000, createdAt: 2_000 };
  const row = (value: Record<string, unknown>): ReferralSandboxRow => value;
  return {
    scope: { ...SCOPE },
    records: {
      users: [row({ id: SCOPE.buyerUserId, emailVerified: 1, bannedAt: null }), row({ id: SCOPE.referrerUserId, emailVerified: 1, bannedAt: null })],
      workspaces: [row(workspace({ id: SCOPE.buyerWorkspaceId, owner: SCOPE.buyerUserId })),
        row(workspace({ id: SCOPE.referrerWorkspaceId, owner: SCOPE.referrerUserId }))],
      referralCodes: [row({ referralCodeId: "referral_code_1", code: "CODE-1", userId: SCOPE.referrerUserId,
        workspaceId: SCOPE.referrerWorkspaceId, createdAt: 100, revokedAt: null })],
      registrations: [row(registration)], enrollments: [row({ enrollmentId: SCOPE.enrollmentId, userId: SCOPE.buyerUserId,
        campaignId: SCOPE.campaignId, ruleKey: SCOPE.ruleKey, campaignRevision: SCOPE.campaignRevision, sourceKind: "payment",
        sourceId: registration.registrationId, targetUserId: SCOPE.referrerUserId, workspaceId: SCOPE.referrerWorkspaceId,
        startsAt: enrollment.startsAt, paymentsUntil: enrollment.paymentsUntil, claimId: null, rejectionCode: null, createdAt: 1_100 })],
      revisions: [row({ revisionId: "revision_1", campaignId: SCOPE.campaignId, revision: SCOPE.campaignRevision, terms, publishedAt: 400 })],
      pins: [row({ id: "pin_1", enrollmentId: SCOPE.enrollmentId, providerScope: enrollment.providerScope, createdAt: 1_100 })],
      histories: [row(history)],
      snapshots: [row({ id: "snapshot_1", provider: "stripe", accountId: SCOPE.accountId, providerMode: "test",
        paymentId: SCOPE.canonicalPaymentId, eventId: SCOPE.originalEventId, buyerId: SCOPE.buyerUserId,
        workspaceId: SCOPE.buyerWorkspaceId, eventCreatedAt: 2_000, observedAt: 2_500, createdAt: 2_500, snapshot })],
      referralPayments: [row({ id: "rebate_receipt_1", identity: receipt.identity, enrollmentId: SCOPE.enrollmentId,
        buyerUserId: SCOPE.buyerUserId, canonicalPaymentId: SCOPE.canonicalPaymentId, receipt, version: 1,
        createdAt: 3_000, updatedAt: 3_000, recoverAt: decision.award.availableAt })],
      purchases: [row(purchase)],
      paymentFacts: [row({ id: "payment_fact_1", purchaseId: SCOPE.purchaseId, provider: "stripe", accountId: SCOPE.accountId,
        providerMode: "test", eventId: SCOPE.originalEventId, objectId: "pi_test_1", coverageKey: "coverage_1", status: "paid",
        coverageStart: 2_000, coverageEnd: null, anchor: 2_000, occurredAt: 2_000,
        fact: { provider: "stripe", accountId: SCOPE.accountId, mode: "test", eventId: SCOPE.originalEventId,
          objectId: "pi_test_1", customerId: "cus_test_1", productId: "prod_remote_1", priceId: "price_test_1",
          checkoutSessionId: "cs_test_1", paymentIntentId: "pi_test_1", coverageKey: "coverage_1", quantity: 1,
          status: "paid", coverageStart: 2_000, coverageEnd: null, anchor: 2_000, occurredAt: 2_000 },
        processedAt: 2_600, nextAttemptAt: null, createdAt: 2_000 })],
      claims: [row({ claimId: "claim_1", admissionKey: "admission_1", campaignId: SCOPE.campaignId,
        campaignRevision: SCOPE.campaignRevision, ruleKey: SCOPE.ruleKey, actorUserId: SCOPE.buyerUserId,
        targetUserId: SCOPE.referrerUserId, workspaceId: SCOPE.referrerWorkspaceId, sourceKind: "payment",
        sourceId: SCOPE.canonicalPaymentId, budgetUnits: decision.award.terms.budgetUnits, periodKey: "payment",
        requestKey: "referral-payment:rebate_receipt_1", parameters: "{}", createdAt: 3_000 })],
      rewards: [row({ rewardId: "reward_rebate", claimId: "claim_1", campaignId: SCOPE.campaignId,
        campaignRevision: SCOPE.campaignRevision, ruleKey: SCOPE.ruleKey, sourceKind: "payment", sourceId: SCOPE.canonicalPaymentId,
        targetUserId: SCOPE.referrerUserId, workspaceId: SCOPE.referrerWorkspaceId, packageId: "referral_credits",
        packageRevision: 1, quantity: decision.award.originalQuantity, budgetUnits: decision.award.terms.budgetUnits,
        startsAt: decision.award.availableAt, expiresAt: null, occurrence: 0, status: "pending", fulfillmentIds: [],
        lastError: null, attemptCount: 0, nextAttemptAt: decision.award.availableAt, createdAt: 3_000, updatedAt: 3_000, canceledAt: null })],
      sources: [row({ sourceRecordId: "source_purchase", ...purchaseTarget(SCOPE.buyerWorkspaceId),
        sourceKey: purchasedGrant.sourceKey, sourceKind: "purchase", sourceId: SCOPE.purchaseId, parameters: "{}", createdAt: 2_000 })],
      fulfillments: [], grants: [row(purchasedGrant)], buckets: [row(bucket)],
      ledger: [row({ entryId: "ledger_purchase", ...purchaseTarget(SCOPE.buyerWorkspaceId), eventId: purchaseEvent.eventId,
        bucketId: bucket.bucketId, operationId: null, availableDelta: 20, heldDelta: 0, consumedDelta: 0, expiredDelta: 0,
        reversedDelta: 0, createdAt: 2_000 })],
      events: [row(purchaseEvent)], requests: [], receipts: [],
    },
  };
}

function purchaseTarget(workspaceId: string) {
  return { workspaceId, scopeKey: JSON.stringify([workspaceId, null, null]), resourceKind: null, resourceId: null };
}

/** @aiUsage Detach a synthetic checkpoint before a rejection mutation. */
export function clone(evidence: ReferralSandboxEvidence): ReferralSandboxEvidence {
  return structuredClone(evidence);
}

/** @aiUsage Build the same synthetic payment after the original reward is issued. */
export function creditedEvidence(): ReferralSandboxEvidence {
  const evidence = pendingEvidence();
  const receipt = evidence.records.referralPayments[0].receipt as ReferralPaymentReceipt;
  const now = receipt.originalAward!.availableAt + 1;
  updateDecision({ evidence, now });
  Object.assign(evidence.records.rewards[0], { status: "succeeded", fulfillmentIds: ["fulfillment_rebate"], attemptCount: 1, updatedAt: now });
  const quantity = receipt.originalAward!.originalQuantity;
  const target = purchaseTarget(SCOPE.referrerWorkspaceId);
  const effect = { key: "rebate-effect", target: { workspaceId: SCOPE.referrerWorkspaceId }, packageRef: { id: "referral_credits", revision: 1 },
    effect: { id: "rebate-credit", kind: "credit_grant", wallet: { id: "wallet", revision: 1 }, amount: 1,
      eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } },
    quantity, startsAt: receipt.originalAward!.availableAt, anchor: 2_000, expiresAt: null, periodEnd: null,
    sourceId: "reward_rebate", sourceKind: "promotion", actorId: "system:promotion", reason: "promotion_reward" };
  const grant = { ...evidence.records.grants[0], ...target, grantId: "grant_rebate", sourceRecordId: "source_rebate",
    sourceKey: effect.key, sourceKind: "promotion", sourceId: "reward_rebate", effectId: effect.effect.id,
    packageId: "referral_credits", amount: quantity, startsAt: effect.startsAt };
  evidence.records.grants = [...evidence.records.grants, grant];
  evidence.records.sources = [...evidence.records.sources, { sourceRecordId: "source_rebate", ...target,
    sourceKey: effect.key, sourceKind: "promotion", sourceId: "reward_rebate", parameters: "{}", createdAt: now }];
  evidence.records.buckets = [...evidence.records.buckets, { ...evidence.records.buckets[0], ...target, bucketId: "bucket_rebate",
    balanceId: "balance_rebate", grantId: grant.grantId, available: quantity, startsAt: grant.startsAt }];
  evidence.records.fulfillments = [{ id: "fulfillment_rebate", ...target, sourceId: "reward_rebate", sourceKind: "promotion",
    effectKey: effect.key, effectId: effect.effect.id, grantId: grant.grantId, status: "succeeded", effectSnapshot: effect }];
  evidence.records.requests = ["owner", "grant"].map((phase, index) => ({ id: "source_request_" + phase, ...target,
    scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey: promotionSourceRequestKey({ rewardId: "reward_rebate", phase: phase as "owner" | "grant" }),
    parameters: index === 0 ? { workspaceId: SCOPE.referrerWorkspaceId } : {
      input: { source: { kind: "promotion", rewardId: "reward_rebate" }, target: { workspaceId: SCOPE.referrerWorkspaceId },
        packageRef: effect.packageRef, quantity, startsAt: effect.startsAt, expiresAt: null }, effects: [effect] }, createdAt: now }));
  addLedgerChange({ evidence, grantId: grant.grantId, amount: quantity, id: "rebate_issued", action: "issued", now });
  return evidence;
}

/** @aiUsage Advance a supplied synthetic checkpoint through partial or full original-source reversal. */
export function refundedEvidence({ prior, full }: { prior: ReferralSandboxEvidence; full: boolean }): ReferralSandboxEvidence {
  const evidence = clone(prior);
  const old = evidence.records.snapshots[0].snapshot as TrustedPaymentSnapshot;
  const receipt = evidence.records.referralPayments[0].receipt as ReferralPaymentReceipt;
  const now = receipt.updatedAt + 1_000;
  const amount = full ? 1_000 : 500;
  const eventId = full ? "evt_full_refund" : "evt_partial_refund";
  const snapshot: TrustedPaymentSnapshot = { ...old, eventId, eventCreatedAt: now, observedAt: now, refundedMinor: amount,
    eligibleRefundedMinor: amount, refundAllocation: full ? "full" : "single_line",
    refunds: [{ refundId: "re_partial", chargeId: "ch_test_1", amountMinor: 500, status: "succeeded", occurredAt: now },
      ...(full ? [{ refundId: "re_full", chargeId: "ch_test_1", amountMinor: 500, status: "succeeded", occurredAt: now }] : [])] };
  evidence.records.snapshots = [...evidence.records.snapshots, { ...evidence.records.snapshots[0], id: "snapshot_" + eventId,
    eventId, eventCreatedAt: now, observedAt: now, snapshot }];
  const original = evidence.records.paymentFacts[0];
  evidence.records.paymentFacts = [...evidence.records.paymentFacts, { ...original, id: "fact_" + eventId, eventId, objectId: "ch_test_1:pi_test_1",
    status: "refunded", occurredAt: now, processedAt: now,
    fact: { ...(original.fact as object), eventId, objectId: "ch_test_1:pi_test_1", status: "refunded", occurredAt: now,
      reversal: { amountMinor: amount, totalMinor: 1_000, requiresReview: !full } } }];
  updateDecision({ evidence, now, snapshot });
  receipt.reversalStatus = "succeeded";
  if (full) {
    Object.assign(evidence.records.rewards[0], { status: "canceled", canceledAt: now, lastError: null, updatedAt: now });
    Object.assign(evidence.records.fulfillments[0], { status: "canceled" });
    evidence.records.requests = [...evidence.records.requests, { id: "source_request_revoke", ...purchaseTarget(SCOPE.referrerWorkspaceId),
      scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey: promotionSourceRequestKey({ rewardId: "reward_rebate", phase: "revoke" }),
      parameters: { source: { kind: "promotion", rewardId: "reward_rebate" }, target: { workspaceId: SCOPE.referrerWorkspaceId } } }];
    for (const grant of evidence.records.grants) {
      const bucket = evidence.records.buckets.find((row) => row.grantId === grant.grantId)!;
      const remaining = bucket.available as number;
      Object.assign(grant, { revokedAt: now });
      Object.assign(bucket, { available: 0, reversed: grant.amount, revoked: 1 });
      addLedgerChange({ evidence, grantId: grant.grantId as string, amount: remaining, id: "revoke_" + grant.grantId, action: "revoked", now });
      evidence.records.receipts = [...evidence.records.receipts, { receiptId: "receipt_revoke_" + grant.grantId,
        ...purchaseTarget(grant.workspaceId as string), guard: 1, requestKey: "promotion:revoke:" + grant.grantId,
        command: { method: "revokeGrant", input: { grantId: grant.grantId, target: { workspaceId: grant.workspaceId }, correlationId: grant.sourceId } },
        result: { ok: true, value: { grantId: grant.grantId, reversed: remaining, held: 0, consumed: 0 } } }];
    }
  } else {
    const quantity = receipt.cumulativeRevokeQuantity;
    const bucket = evidence.records.buckets.find((row) => row.grantId === "grant_rebate")!;
    Object.assign(bucket, { available: 10 - quantity, reversed: quantity });
    const result = { originalQuantity: 10, requestedQuantity: quantity, cumulativeQuantity: quantity, reversed: quantity,
      held: 0, consumed: 0, unrecovered: 0, requiresReview: false,
      effects: [{ grantId: "grant_rebate", effectId: "rebate-credit", definition: { id: "wallet", revision: 1 }, unit: "token",
        desired: quantity, reversed: quantity, unrecovered: 0, held: 0, consumed: 0 }] };
    evidence.records.requests = [...evidence.records.requests, { id: "source_request_partial", ...purchaseTarget(SCOPE.referrerWorkspaceId),
      scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey: JSON.stringify(["promotion", "reward_rebate", "reversal-state"]), parameters: result }];
    evidence.records.receipts = [{ receiptId: "receipt_partial", ...purchaseTarget(SCOPE.referrerWorkspaceId), guard: 1,
      requestKey: "partial-reversal", command: { method: "reverseFromSource",
        input: { source: { kind: "promotion", rewardId: "reward_rebate" }, target: { workspaceId: SCOPE.referrerWorkspaceId },
          cumulativeQuantity: quantity, originalQuantity: 10, evidenceId: receipt.decision.status === "eligible" ? receipt.decision.award.evidenceId : "" } },
      result: { ok: true, value: result } }];
    addLedgerChange({ evidence, grantId: "grant_rebate", amount: quantity, id: "partial_reversal", action: "reversed", now });
  }
  return evidence;
}

function updateDecision({ evidence, now, snapshot }: { evidence: ReferralSandboxEvidence; now: number; snapshot?: TrustedPaymentSnapshot }) {
  const row = evidence.records.referralPayments[0];
  const receipt = row.receipt as ReferralPaymentReceipt;
  const payment = snapshot ?? evidence.records.snapshots[0].snapshot as TrustedPaymentSnapshot;
  const decision = selectReferralPayment({ enrollment: receipt.enrollment, canonicalPaymentId: SCOPE.canonicalPaymentId, previous: [receipt], now,
    history: { complete: true, payments: [{ ...receipt.enrollment.providerScope, canonicalPaymentId: payment.paymentId,
      buyerUserId: SCOPE.buyerUserId, workspaceId: SCOPE.buyerWorkspaceId, productRefs: payment.productRefs, currency: "usd",
      eligibleCashMinor: payment.eligibleCashMinor, refundedEligibleMinor: payment.eligibleRefundedMinor, hasDiscount: false,
      discountAllowsReferral: true, paidAt: payment.paidAt, status: payment.refundedMinor ? "refunded" : "paid",
      completeness: "complete", evidenceId: JSON.stringify([payment.paymentId, payment.eventId]) }] } });
  if (decision.status !== "eligible") {
    throw new Error("synthetic_credit_not_eligible");
  }
  Object.assign(receipt, { decision, updatedAt: now, version: receipt.version + 1, cumulativeRevokeQuantity: decision.award.revokeQuantity });
  Object.assign(row, { updatedAt: now, version: receipt.version });
}

function addLedgerChange({ evidence, grantId, amount, id, action, now }: {
  evidence: ReferralSandboxEvidence; grantId: string; amount: number; id: string; action: "issued" | "reversed" | "revoked"; now: number;
}) {
  const grant = evidence.records.grants.find((row) => row.grantId === grantId)!;
  const bucket = evidence.records.buckets.find((row) => row.grantId === grantId)!;
  const eventId = "billing_event_" + id;
  evidence.records.events = [...evidence.records.events, { ...evidence.records.events[0], ...purchaseTarget(grant.workspaceId as string),
    sequence: evidence.records.events.length + 1, eventId, grantId, sourceId: grant.sourceId, sourceKey: grant.sourceKey,
    change: { kind: action === "reversed" ? "balance" : "grant", action, amount } }];
  evidence.records.ledger = [...evidence.records.ledger, { ...evidence.records.ledger[0], ...purchaseTarget(grant.workspaceId as string),
    entryId: "ledger_" + id, eventId, bucketId: bucket.bucketId, availableDelta: action === "issued" ? amount : -amount,
    heldDelta: 0, consumedDelta: 0, expiredDelta: 0, reversedDelta: action === "issued" ? 0 : amount, createdAt: now }];
}
