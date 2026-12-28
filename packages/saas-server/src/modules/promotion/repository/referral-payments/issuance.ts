/** @aiPurpose Bind an accepted financial stop to the already committed original Reward and native Billing closure. */
import "server-only";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { buildPromotionSourceClosure, type BillingStatement } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { selectReferralPaymentClosure, REFERRAL_PAYMENT_REQUEST_PREFIX } from "@xsaas/saas-server/modules/promotion/referral-payments/persistence-policy.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";

/** @aiPurpose Supply statements directly after the winning receipt write; never execute a later async hold as a substitute. */
export function referralPaymentIssuanceStatements({ db, receipt }: { db: DrizzleD1Database; receipt: ReferralPaymentReceipt }): BillingStatement[] {
  const closure = selectReferralPaymentClosure(receipt);
  if (!closure) {
    return [];
  }
  const { phase } = closure;
  const { selection, input } = originalRewardSelection({ receipt, closure });
  return [...buildPromotionSourceClosure({ db, selection, input, phase, now: receipt.updatedAt }), {
    query: `WITH selected AS (${selection.query}) UPDATE promotion_reward SET
      status = ?, "lastError" = ?, "nextAttemptAt" = ?, "updatedAt" = ?,
      "canceledAt" = ${phase === "revoke" ? 'coalesce("canceledAt", ?)' : '"canceledAt"'}
      WHERE "rewardId" = (SELECT "rewardId" FROM selected) AND changes() = 1 AND status <> 'canceled'
        ${phase === "hold" ? `AND ("lastError" IS NULL OR "lastError" NOT IN ('source_hold_pending', 'source_held'))
          ${closure.review ? "" : "AND status <> 'succeeded'"}` : ""}`,
    values: [...(selection.values ?? []), phase === "revoke" ? "canceled" : "blocked",
      phase === "revoke" ? "cancellation_pending" : "source_hold_pending", receipt.updatedAt, receipt.updatedAt,
      ...(phase === "revoke" ? [receipt.updatedAt] : [])],
  }];
}

function originalRewardSelection({ receipt, closure }: {
  receipt: ReferralPaymentReceipt; closure: NonNullable<ReturnType<typeof selectReferralPaymentClosure>>;
}) {
  const planned = originalRewardTerms(closure.planned);
  const target = { workspaceId: receipt.enrollment.target.workspaceId };
  const selection: BillingStatement = {
    query: `SELECT r."rewardId", (c."claimId" IS NOT NULL OR json_extract(p.receipt, '$.rewardId') IS NOT NULL) AS required,
      (r."rewardId" IS NOT NULL AND ? = 1
        AND p."enrollmentId" = ? AND p."buyerUserId" = ? AND p."canonicalPaymentId" = ?
        AND (json_extract(p.receipt, '$.rewardId') IS NULL OR json_extract(p.receipt, '$.rewardId') = r."rewardId")
        AND c."sourceKind" = 'payment' AND c."sourceId" = p."canonicalPaymentId"
        AND c."campaignId" = ? AND c."campaignRevision" = ? AND c."ruleKey" = ?
        AND c."targetUserId" = ? AND c."workspaceId" = ? AND c."budgetUnits" = ?
        AND r."campaignId" = c."campaignId" AND r."campaignRevision" = c."campaignRevision" AND r."ruleKey" = c."ruleKey"
        AND r."sourceKind" = c."sourceKind" AND r."sourceId" = c."sourceId"
        AND r."targetUserId" = c."targetUserId" AND r."workspaceId" = c."workspaceId"
        AND r."packageId" = ? AND r."packageRevision" = ? AND r.quantity = ? AND r."budgetUnits" = ?
        AND r."startsAt" = ? AND r."expiresAt" IS ?) AS valid
      FROM promotion_referral_payment p
      LEFT JOIN promotion_claim c ON c."actorUserId" = p."buyerUserId" AND c."requestKey" = ? || p.id
      LEFT JOIN promotion_reward r ON r."claimId" = c."claimId" AND r.occurrence = 0
      WHERE p.identity = ?`,
    values: [closure.originalMatches ? 1 : 0,
      receipt.enrollment.enrollmentId, receipt.enrollment.buyerUserId, receipt.canonicalPaymentId,
      receipt.enrollment.campaignId, receipt.enrollment.campaignRevision, receipt.enrollment.ruleKey,
      receipt.enrollment.target.userId, target.workspaceId, planned.budgetUnits,
      planned.packageRef.id, planned.packageRef.revision, planned.quantity, planned.budgetUnits,
      planned.startsAt, planned.expiresAt, REFERRAL_PAYMENT_REQUEST_PREFIX, receipt.identity],
  };
  const input = { target, packageRef: planned.packageRef, quantity: planned.quantity,
    startsAt: planned.startsAt, expiresAt: planned.expiresAt };
  return { selection, input };
}

function originalRewardTerms(planned: NonNullable<ReturnType<typeof selectReferralPaymentClosure>>["planned"]) {
  return {
    packageRef: planned?.packageRef ?? { id: "", revision: 0 }, quantity: planned?.quantity ?? 0,
    budgetUnits: planned?.budgetUnits ?? 0, startsAt: planned?.startsAt ?? 0, expiresAt: planned?.expiresAt ?? null,
  };
}
