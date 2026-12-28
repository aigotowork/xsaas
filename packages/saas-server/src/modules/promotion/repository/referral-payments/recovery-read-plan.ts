/** @aiPurpose Describe native referral recovery SELECTs for D1 and Node observation without loading runtime adapters. */
import type { ReferralPaymentRecoveryScope } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { MAX_BUYERS_PER_RECOVERY, validateReferralRecoveryInput } from "@xsaas/saas-server/modules/promotion/referral-payments/recovery-read.ts";

const RECOVERY_WORK = `SELECT s."buyerId", s."paymentId", s.provider, s."accountId", s."providerMode",
  e."enrollmentId", coalesce(a."lastAttemptAt", 0) AS due
  FROM commerce_payment_snapshot s JOIN promotion_enrollment e ON e."userId" = s."buyerId" AND e."sourceKind" = 'payment'
  LEFT JOIN promotion_referral_payment r ON r."enrollmentId" = e."enrollmentId" AND r."canonicalPaymentId" = s."paymentId"
  LEFT JOIN promotion_referral_payment_recovery a ON a."buyerUserId" = s."buyerId"
  WHERE s."buyerId" IS NOT NULL AND json_extract(s.snapshot, '$.state') = 'paid'
    AND (r.id IS NULL OR s."observedAt" > r."updatedAt" OR r."recoverAt" <= ?)`;

/** @aiPurpose Offer the single native eligibility/order query to mutation and observation. @aiUsage The scoped result contains booleans only, never other buyers or an alternative population. */
export function createReferralRecoveryCandidateQuery({ now, limit = MAX_BUYERS_PER_RECOVERY, scope }: {
  now: number; limit?: number; scope?: ReferralPaymentRecoveryScope;
}): RecoveryReadStatement {
  validateReferralRecoveryInput({ now, limit });
  const sql = `WITH work AS (${RECOVERY_WORK}), selected AS (
    SELECT "buyerId", min(due) AS due FROM work GROUP BY "buyerId" ORDER BY due, "buyerId" LIMIT ?)`;
  if (!scope) {
    return { sql: sql + ' SELECT "buyerId" FROM selected ORDER BY due, "buyerId"', params: [now, limit] };
  }
  return { sql: sql + ` SELECT EXISTS(SELECT 1 FROM selected WHERE "buyerId" = ?) AS selected,
    EXISTS(SELECT 1 FROM work WHERE "buyerId" = ? AND "enrollmentId" = ? AND "paymentId" = ?
      AND provider = ? AND "accountId" = ? AND "providerMode" = ?) AS ready`,
  params: [now, limit, scope.buyerUserId, scope.buyerUserId, scope.enrollmentId, scope.canonicalPaymentId,
    scope.provider, scope.accountId, scope.mode] };
}

/** @aiPurpose Describe internal persistence inputs once, preserving the collector's original ambiguity populations. @aiUsage Execute each named SELECT once; these rows are not the offered domain DTO. */
export function createReferralRecoveryReadPlan({ scope, now }: { scope: ReferralPaymentRecoveryScope; now: number }) {
  return {
    users: select({ table: "user", where: "id IN (?, ?)", params: [scope.buyerUserId, scope.referrerUserId] }),
    workspaces: select({ table: "team", where: "id IN (?, ?)", params: [scope.buyerWorkspaceId, scope.referrerWorkspaceId] }),
    enrollments: select({ table: "promotion_enrollment", where: '"enrollmentId" = ? OR ("userId" = ? AND "campaignId" = ? AND "ruleKey" = ?)',
      params: [scope.enrollmentId, scope.buyerUserId, scope.campaignId, scope.ruleKey] }),
    pins: select({ table: "promotion_referral_payment_scope", where: '"enrollmentId" = ?', params: [scope.enrollmentId] }),
    histories: select({ table: "commerce_payment_history", where: 'provider = ? AND "accountId" = ? AND "providerMode" = ? AND "buyerId" = ?',
      params: [scope.provider, scope.accountId, scope.mode, scope.buyerUserId] }),
    snapshots: select({ table: "commerce_payment_snapshot", where: 'provider = ? AND "accountId" = ? AND "providerMode" = ? AND ("buyerId" = ? OR "paymentId" = ?)',
      params: [scope.provider, scope.accountId, scope.mode, scope.buyerUserId, scope.canonicalPaymentId] }),
    referralPayments: select({ table: "promotion_referral_payment", where: '"enrollmentId" = ? OR ("buyerUserId" = ? AND "canonicalPaymentId" = ?)',
      params: [scope.enrollmentId, scope.buyerUserId, scope.canonicalPaymentId] }),
    rewards: select({ table: "promotion_reward", where: '"campaignId" = ? AND "ruleKey" = ? AND ("targetUserId" = ? OR "sourceId" = ?)',
      params: [scope.campaignId, scope.ruleKey, scope.referrerUserId, scope.canonicalPaymentId] }),
    attempts: select({ table: "promotion_referral_payment_recovery", where: '"buyerUserId" = ?', params: [scope.buyerUserId] }),
    selection: createReferralRecoveryCandidateQuery({ scope, now }),
  };
}

function select({ table, where, params }: { table: string; where: string; params: readonly (string | number | null)[] }): RecoveryReadStatement {
  return { sql: `SELECT * FROM ${table} WHERE ${where}`, params };
}

interface RecoveryReadStatement { sql: string; params: readonly (string | number | null)[] }
