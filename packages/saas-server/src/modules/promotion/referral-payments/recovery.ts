/** @aiPurpose Compose real Stripe payment recovery, frozen referral terms, D1 admission and Billing reversal. */
import "server-only";
import type { TrustedPaymentHistory, TrustedPaymentSnapshot, TrustedPaymentEvidence } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { createReferralPaymentsService } from "./service";
import { toReferralEvidence } from "./policy";
import { MAX_BUYERS_PER_RECOVERY, projectReferralRecoveryProgress, validateReferralRecoveryInput } from "./recovery-read";
import type { ReferralPaymentRecoveryDependencies } from "./ports";
import type { ReferralPaymentEnrollment, ReferralPaymentReceipt, ReferralPaymentReconciliationResult, ReferralPaymentRecovery, ReferralPaymentRecoveryProgress, ReferralPaymentRecoveryResult, ReferralPaymentRecoveryScope } from "./contracts";

const MAX_HISTORY_PAGES = 10;
const HISTORY_PAGE_SIZE = 100;
const MAX_DECISIONS_PER_BUYER = 20;

export function createReferralPaymentRecovery({ repo, recovery, claims, rewards, onboarding, payments: reader, syncHistory: syncBuyerHistory, now: clock }: ReferralPaymentRecoveryDependencies): ReferralPaymentRecovery {
  return { reconcile: reconcileBuyerReferralPayments, recover: recoverReferralPayments, readProgress: readReferralPaymentRecoveryProgress };

  /** @aiPurpose Process one buyer's durable paid/refund facts through the real native services. @aiUsage Trusted webhook/recovery/admin only; provider work is bounded reads, never resource creation or charging. */
  async function reconcileBuyerReferralPayments({ buyerId, now = clock(), syncHistory = true }: {
    buyerId: string; now?: number; syncHistory?: boolean;
  }): Promise<ReferralPaymentReconciliationResult> {
    const [enrolled, actor] = await Promise.all([
      onboarding.getReferralPaymentEnrollments({ buyerUserId: buyerId }), recovery.readBuyer({ buyerId }),
    ]);
    const counts: ReferralPaymentReconciliationResult = { examined: 0, waiting: 0, eligible: 0, review: 0, ineligible: 0, receiptAdvanced: false, history: null };
    if (enrolled.length === 0 || !actor) {
      return counts;
    }
    const progress = syncHistory ? await syncBuyerHistory({ buyerId, now }) : null;
    counts.history = progress;
    const history = await loadHistory({ buyerId });
    const latestPaidAt = history.payments.reduce((latest, payment) => Math.max(latest, payment.paidAt ?? 0), 0);
    if (progress?.status === "complete" && (progress.completeThrough ?? -1) < latestPaidAt) {
      counts.history = await syncBuyerHistory({ buyerId, now, restart: true });
      history.historyComplete = false;
    }
    const { enrollments, previous } = await loadEnrolledHistory({ enrolled, buyerId, history });
    const service = createReferralPaymentsService({
      now: () => now,
      getEnrollment: async ({ enrollmentId }) => enrollments.get(enrollmentId) ?? null,
      async getHistory({ enrollment, canonicalPaymentId }) {
        const complete = history.historyComplete && history.nextCursor === null && history.completeThrough !== null && history.completeThrough >= latestPaidAt;
        const receipt = previous.get(enrollment.enrollmentId)?.find((item) => item.canonicalPaymentId === canonicalPaymentId);
        const continuation = !complete && counts.history?.status === "scanning" && history.paymentsComplete && history.nextCursor === null && receipt?.originalAward
          ? { ...(await readOriginalPayment(receipt)), current: history.payments.find((payment) => payment.paymentId === canonicalPaymentId) ?? null }
          : undefined;
        return { payments: history.payments.filter((payment) => payment.state === "paid").map(toReferralEvidence), complete, continuation };
      },
      getReceipt: repo.getReceipt,
      listReceipts: async ({ enrollmentId }) => previous.get(enrollmentId) ?? [],
      async saveReceipt(input) {
        const changed = await repo.saveReceipt(input);
        if (changed) {
          counts.receiptAdvanced = true;
          const items = previous.get(input.receipt.enrollment.enrollmentId) ?? [];
          previous.set(input.receipt.enrollment.enrollmentId, [...items.filter((item) => item.identity !== input.receipt.identity), input.receipt]);
        }
        return changed;
      },
      findAward: repo.findAward,
      async admitAward({ enrollment, award, receiptVersion }) {
        const requestKey = await repo.getRequestKey({ identity: award.identity });
        const receipt = await claims.claimFromFact({
          actor: { userId: buyerId, verified: Boolean(actor.verified), suspended: actor.suspended, personalWorkspaceId: enrollment.buyerWorkspaceId },
          target: enrollment.target, campaignId: enrollment.campaignId, ruleKey: enrollment.ruleKey,
          enrollmentId: enrollment.enrollmentId, source: { kind: "payment", sourceId: award.canonicalPaymentId },
          sourceOccurredAt: award.availableAt - award.terms.delaySeconds * 1000,
          reward: award.terms, periodKey: "payment", requestKey, now,
          factAuthorization: { receiptIdentity: award.identity, receiptVersion },
          registeredAt: enrollment.registeredAt,
          productRef: history.payments.find((payment) => payment.paymentId === award.canonicalPaymentId)?.productRefs[0],
        });
        if (!receipt.ok) {
          return { ok: false, failure: receipt.error };
        }
        const reward = receipt.value.rewards[0];
        if (!reward || receipt.value.rewards.length !== 1) {
          throw new Error("promotion_rebate_reward_ambiguous");
        }
        return { ok: true, rewardId: reward.rewardId };
      },
      reverseAward: (input) => rewards.reverse(input),
      holdAward: (input) => rewards.hold(input),
    });
    const prioritized = prioritizeReferralPayments({ enrollments, previous, payments: history.payments });
    for (const { enrollment, payment } of prioritized.slice(0, MAX_DECISIONS_PER_BUYER)) {
      const receipt = await service.reconcile({ enrollmentId: enrollment.enrollmentId, canonicalPaymentId: payment.paymentId });
      if (receipt) {
        counts.examined++;
        counts[receipt.decision.status]++;
      }
    }
    return counts;
  }

  async function loadEnrolledHistory({ enrolled, buyerId, history }: {
    enrolled: Awaited<ReturnType<ReferralPaymentRecoveryDependencies["onboarding"]["getReferralPaymentEnrollments"]>>;
    buyerId: string; history: TrustedPaymentHistory;
  }) {
    const enrollments = new Map<string, ReferralPaymentEnrollment>();
    const previous = new Map<string, ReferralPaymentReceipt[]>();
    for (const entry of enrolled) {
      if (!entry.rule.referralPayment || entry.enrollment.paymentsUntil === null) {
        continue;
      }
      const receipts = await repo.listReceipts({ enrollmentId: entry.enrollment.enrollmentId });
      previous.set(entry.enrollment.enrollmentId, receipts);
      const pin = await repo.getProviderScope({ enrollmentId: entry.enrollment.enrollmentId });
      const first = history.payments.filter((payment) => payment.state === "paid").sort((left, right) => (left.paidAt ?? Infinity) - (right.paidAt ?? Infinity)
        || left.paymentId.localeCompare(right.paymentId))[0];
      const providerScope = pin ?? first;
      if (!providerScope) {
        continue;
      }
      enrollments.set(entry.enrollment.enrollmentId, {
        enrollmentId: entry.enrollment.enrollmentId, campaignId: entry.enrollment.campaignId,
        campaignRevision: entry.enrollment.campaignRevision, ruleKey: entry.enrollment.ruleKey,
        buyerUserId: buyerId, buyerWorkspaceId: entry.buyerWorkspaceId,
        registeredAt: entry.registeredAt,
        target: { userId: entry.enrollment.targetUserId, workspaceId: entry.enrollment.targetWorkspaceId },
        startsAt: entry.enrollment.startsAt, paymentsUntil: entry.enrollment.paymentsUntil,
        providerScope: { provider: providerScope.provider, accountId: providerScope.accountId, mode: providerScope.mode },
        rule: entry.rule.referralPayment,
      });
    }
    return { enrollments, previous };
  }

  /** @aiPurpose Recover missing wake-ups, waiting awards and newer refund observations. @aiUsage Parent scheduler calls with a trusted UTC millisecond clock; at most five buyers and twenty decisions per buyer, with bounded Stripe read-only history pages. */
  async function recoverReferralPayments({ now = clock(), limit = MAX_BUYERS_PER_RECOVERY }: {
    now?: number; limit?: number;
  } = {}): Promise<ReferralPaymentRecoveryResult> {
    validateReferralRecoveryInput({ now, limit });
    const candidates = await recovery.selectBuyers({ now, limit });
    const result: ReferralPaymentRecoveryResult = { buyers: candidates.length, examined: 0, failed: 0, results: [] };
    for (const candidate of candidates) {
      await recovery.recordAttempt({ buyerId: candidate.buyerId, now });
      try {
        const reconciled = await reconcileBuyerReferralPayments({ buyerId: candidate.buyerId, now });
        result.examined += reconciled.examined;
        result.results.push({ buyerUserId: candidate.buyerId, selected: true, execution: "settled", reconciliation: reconciled });
      } catch {
        result.failed++;
        result.results.push({ buyerUserId: candidate.buyerId, selected: true, execution: "failed",
          code: "reconciliation_failed", advancement: "unknown" });
        const due = await repo.listDue({ now });
        for (const receipt of due.filter((item) => item.enrollment.buyerUserId === candidate.buyerId)) {
          await repo.postpone({ identity: receipt.identity, now });
        }
      }
    }
    return result;
  }

  /** @aiPurpose Observe one exact recovery scope without provider calls, mutations or implicit repair. @aiUsage Trusted internal callers supply authority; invalid ownership fails closed in the pure native projection. */
  async function readReferralPaymentRecoveryProgress({ scope, now = clock() }: { scope: ReferralPaymentRecoveryScope; now?: number }): Promise<ReferralPaymentRecoveryProgress> {
    const rows = await recovery.readProgressFacts({ scope, now });
    return projectReferralRecoveryProgress({ scope, now, rows });
  }

  async function loadHistory({ buyerId }: { buyerId: string }): Promise<TrustedPaymentHistory> {
    const payments: TrustedPaymentSnapshot[] = [];
    let cursor: string | undefined;
    let historyComplete = true;
    let paymentsComplete = true;
    let completeThrough: number | null = null;
    for (let page = 0; page < MAX_HISTORY_PAGES; page++) {
      const result = await reader.listPayments({ buyerId, limit: HISTORY_PAGE_SIZE, cursor });
      payments.push(...result.payments);
      historyComplete &&= result.historyComplete;
      paymentsComplete &&= result.paymentsComplete;
      completeThrough = completeThrough === null ? result.completeThrough
        : result.completeThrough === null ? null : Math.min(completeThrough, result.completeThrough);
      if (!result.nextCursor) {
        return { payments, nextCursor: null, historyComplete, paymentsComplete, completeThrough };
      }
      cursor = result.nextCursor;
    }
    return { payments, nextCursor: cursor ?? null, historyComplete: false, paymentsComplete: false, completeThrough };
  }

  async function readOriginalPayment(receipt: ReferralPaymentReceipt): Promise<TrustedPaymentEvidence> {
    const award = receipt.originalAward;
    if (!award) {
      return { original: null, observations: [], complete: false };
    }
    let evidence: unknown;
    try {
      evidence = JSON.parse(award.evidenceId);
    } catch {
      return { original: null, observations: [], complete: false };
    }
    if (!Array.isArray(evidence) || evidence.length !== 2 || evidence[0] !== receipt.canonicalPaymentId || typeof evidence[1] !== "string") {
      return { original: null, observations: [], complete: false };
    }
    return reader.getPaymentEvidence({ scope: receipt.enrollment.providerScope, paymentId: receipt.canonicalPaymentId, eventId: evidence[1] });
  }
}

function prioritizeReferralPayments({ enrollments, previous, payments }: {
  enrollments: Map<string, ReferralPaymentEnrollment>; previous: Map<string, ReferralPaymentReceipt[]>;
  payments: TrustedPaymentSnapshot[];
}) {
  return [...enrollments.values()].flatMap((enrollment) => {
    const receipts = previous.get(enrollment.enrollmentId) ?? [];
    return payments.filter((payment) => payment.state === "paid")
      .map((payment) => ({ enrollment, payment, existing: receipts.find((receipt) => receipt.canonicalPaymentId === payment.paymentId) }));
  }).filter(({ payment, existing }) => !existing || payment.observedAt > existing.updatedAt
    || existing.decision.status === "waiting" || existing.decision.status === "review"
    || (existing.admissionAttempted && existing.rewardId === null)
    || existing.reversalStatus === "pending")
    .sort((left, right) => (left.existing?.updatedAt ?? 0) - (right.existing?.updatedAt ?? 0));
}
