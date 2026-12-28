/** @aiPurpose Admit independent welcome/referral gifts once and recover the original finite promise. */
import "server-only";
import type { PromotionActor, PromotionClaimsService, PromotionClaimReceipt, PromotionFailureCode } from "../contracts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { NewOnboardingEnrollment, StoredOnboardingRegistration, PromotionOnboardingDependencies } from "./ports";
import { selectOnboardingOffers } from "./policy";
import type { OnboardingEnrollment, OnboardingProgress, PromotionOnboardingService, ReferralPaymentEnrollment } from "./contracts";

const DEFAULT_RECOVERY_LIMIT = 20;
const MAX_RECOVERY_LIMIT = 100;
const PROGRESS_BATCH_SIZE = 4;
const TERMINAL_REFUSALS: ReadonlySet<string> = new Set<PromotionFailureCode>([
  "not_found", "not_eligible", "already_claimed", "limit_reached", "budget_exhausted", "invalid_input", "target_mismatch", "request_conflict",
]);

/** @aiPurpose Trusted Auth/scheduler entrypoint; gifts do not require an invitation. @aiUsage Registration facts and offer snapshots must already exist durably; never call this to manufacture a legacy signup. */
export function createPromotionOnboardingService({ claims, repo, ensureWorkspace, now }: PromotionOnboardingDependencies): PromotionOnboardingService {
  const service: PromotionOnboardingService = {
    async processVerifiedAccount(input) {
      const timestamp = input.now ?? now();
      if (!input.userId || !Number.isSafeInteger(timestamp)) {
        return { ok: false, error: { code: "invalid_input" } };
      }
      const registration = await repo.readRegistration({ userId: input.userId });
      if (!registration) {
        return { ok: false, error: { code: "not_found" } };
      }
      if (registration.suspended) {
        return { ok: false, error: { code: "suspended" } };
      }
      if (!registration.verified || registration.verifiedAt === null || registration.offersJson === null) {
        return { ok: false, error: { code: "unverified" } };
      }
      await repo.touch({ userId: input.userId, now: timestamp });
      const receipts: PromotionClaimReceipt[] = [];
      const workspace = registration.personalWorkspaceId
        ? { id: registration.personalWorkspaceId }
        : await ensureWorkspace({ userId: input.userId });
      if (!workspace) {
        return { ok: true, value: { userId: input.userId, enrollments: await repo.listEnrollments({ userId: input.userId }), claims: receipts, pending: true } };
      }
      const actor = { userId: input.userId, verified: true, suspended: false, personalWorkspaceId: workspace.id };
      if (registration.processedAt !== null) {
        const enrollments = await repo.listEnrollments({ userId: input.userId });
        receipts.push(...await readEnrollmentReceipts({ enrollments, actor }));
        return { ok: true, value: { userId: input.userId, enrollments, claims: receipts, pending: false } };
      }
      const proposed = planOnboardingEnrollments({
        registration, workspaceId: workspace.id, anchor: registration.verifiedAt, now: timestamp,
      });
      await repo.saveEnrollments({ userId: registration.userId, workspaceId: workspace.id, enrollments: proposed });
      const enrollments = await repo.listEnrollments({ userId: input.userId });
      const pending = await claimEnrollments({ enrollments, actor, registration, timestamp, receipts });
      if (!pending) {
        await repo.complete({ userId: registration.userId, now: timestamp });
      }
      return { ok: true, value: {
        userId: input.userId, enrollments, claims: receipts, pending,
      } };
    },
    async recover(input = {}) {
      const limit = input.limit ?? DEFAULT_RECOVERY_LIMIT;
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RECOVERY_LIMIT) {
        throw new Error("Invalid onboarding recovery limit");
      }
      const users = await repo.listPending({ limit });
      const result = { examined: users.length, completed: 0, pending: 0, failed: 0 };
      for (const userId of users) {
        try {
          const processed = await service.processVerifiedAccount({ userId, now: input.now ?? now() });
          if (processed.ok && !processed.value.pending) {
            result.completed++;
          } else {
            result.pending++;
          }
        } catch {
          result.failed++;
        }
      }
      return result;
    },
    listMine: (input) => repo.listEnrollments(input),
    async getEnrollmentProgress({ actor, enrollmentId }) {
      const enrollments = await repo.listEnrollments({ userId: actor.userId });
      const enrollment = enrollments.find((item) => item.enrollmentId === enrollmentId && item.userId === actor.userId);
      if (!enrollment) {
        return null;
      }
      return loadEnrollmentProgress({ actor, enrollment, claims });
    },
    async listMyProgress({ actor }) {
      const enrollments = await repo.listEnrollments({ userId: actor.userId });
      return mapInBatches({ items: enrollments.filter((item) => item.userId === actor.userId && item.sourceKind === "onboarding"),
        batchSize: PROGRESS_BATCH_SIZE, fn: (enrollment) => loadEnrollmentProgress({ actor, enrollment, claims }) });
    },
    async getReferralPaymentEnrollments({ buyerUserId }) {
      const registration = await repo.readRegistration({ userId: buyerUserId });
      if (!registration?.offersJson || !registration.personalWorkspaceId) {
        return [];
      }
      const enrollments = await repo.listEnrollments({ userId: buyerUserId });
      const result: ReferralPaymentEnrollment[] = [];
      for (const enrollment of enrollments) {
        if (enrollment.sourceKind !== "payment") {
          continue;
        }
        const offer = registration.offersJson.find((item) => item.campaignId === enrollment.campaignId
          && item.campaignRevision === enrollment.campaignRevision && item.ruleKey === enrollment.ruleKey);
        const rule = offer?.terms.rules.find((item) => item.key === enrollment.ruleKey && item.kind === "referral_payment");
        if (offer && rule) {
          result.push({ enrollment, buyerWorkspaceId: registration.personalWorkspaceId, registeredAt: registration.registeredAt, revision: {
            ...offer.terms, campaignId: offer.campaignId, revision: offer.campaignRevision,
          }, rule });
        }
      }
      return result;
    },
  };

  async function readEnrollmentReceipts({ enrollments, actor }: {
    enrollments: OnboardingEnrollment[]; actor: PromotionActor;
  }): Promise<PromotionClaimReceipt[]> {
    const receipts: PromotionClaimReceipt[] = [];
    for (const enrollment of enrollments) {
      if (enrollment.claimId) {
        const receipt = await claims.getMine({ actor, claimId: enrollment.claimId });
        if (receipt) {
          receipts.push(receipt);
        }
      }
    }
    return receipts;
  }

  async function claimEnrollments({ enrollments, actor, registration, timestamp, receipts }: {
    enrollments: OnboardingEnrollment[]; actor: PromotionActor; registration: StoredOnboardingRegistration;
    timestamp: number; receipts: PromotionClaimReceipt[];
  }): Promise<boolean> {
    let pending = false;
    for (const enrollment of enrollments) {
      if (enrollment.sourceKind === "payment" || (enrollment.rejectionCode && TERMINAL_REFUSALS.has(enrollment.rejectionCode))) {
        continue;
      }
      const result = await claims.claim({
        actor, target: { userId: enrollment.targetUserId, workspaceId: enrollment.targetWorkspaceId },
        campaignId: enrollment.campaignId, ruleKey: enrollment.ruleKey, enrollmentId: enrollment.enrollmentId,
        source: { kind: enrollment.sourceKind, sourceId: enrollment.sourceId },
        periodKey: "registration", requestKey: `enrollment:${enrollment.enrollmentId}`,
        registeredAt: registration.registeredAt, now: timestamp,
      });
      if (result.ok) {
        receipts.push(result.value);
        enrollment.claimId = result.value.claim.claimId;
        enrollment.rejectionCode = null;
      } else {
        await repo.recordRejection({ enrollmentId: enrollment.enrollmentId, code: result.error.code });
        enrollment.rejectionCode = result.error.code;
        pending ||= !TERMINAL_REFUSALS.has(result.error.code);
      }
    }
    return pending;
  }

  return service;
}

function planOnboardingEnrollments({ registration, workspaceId, anchor, now }: {
  registration: StoredOnboardingRegistration;
  workspaceId: string;
  anchor: number;
  now: number;
}): NewOnboardingEnrollment[] {
  const referrerUserId = registration.referrerUserId;
  const referrerWorkspaceId = registration.referrerWorkspaceId;
  const selected = selectOnboardingOffers({
    offers: registration.offersJson ?? [], registeredAt: registration.registeredAt, verifiedAt: anchor,
    hasReferral: Boolean(registration.referrerUserId && registration.referrerWorkspaceId),
  });
  const proposed: NewOnboardingEnrollment[] = [];
  for (const offer of selected) {
    const referral = offer.rule.kind !== "onboarding";
    if (referral && (!referrerUserId || !referrerWorkspaceId)) {
      continue;
    }
    proposed.push(onboardingEnrollment({ offer, registration, workspaceId, anchor, now }));
  }
  return proposed;
}

function onboardingEnrollment({ offer, registration, workspaceId, anchor, now }: {
  offer: ReturnType<typeof selectOnboardingOffers>[number]; registration: StoredOnboardingRegistration;
  workspaceId: string; anchor: number; now: number;
}): NewOnboardingEnrollment {
  const { referrerUserId, referrerWorkspaceId } = registration;
  const referral = offer.rule.kind !== "onboarding";
  return {
    userId: registration.userId, campaignId: offer.campaignId, campaignRevision: offer.campaignRevision,
    ruleKey: offer.ruleKey, sourceKind: offer.rule.kind === "referral_payment" ? "payment"
      : referral ? "referral_registration" : "onboarding",
    sourceId: registration.registrationId,
    targetUserId: referral && referrerUserId ? referrerUserId : registration.userId,
    targetWorkspaceId: referral && referrerWorkspaceId ? referrerWorkspaceId : workspaceId,
    startsAt: anchor, createdAt: now,
    paymentsUntil: offer.rule.kind === "referral_payment" && offer.rule.referralPayment
      ? anchor + offer.rule.referralPayment.paymentWindowSeconds * 1000 : null,
  };
}

async function loadEnrollmentProgress({ actor, enrollment, claims }: {
  actor: PromotionActor;
  enrollment: OnboardingEnrollment;
  claims: Pick<PromotionClaimsService, "getMine">;
}): Promise<OnboardingProgress> {
  const receipt = enrollment.claimId ? await claims.getMine({ actor, claimId: enrollment.claimId }) : null;
  const rewards = receipt?.rewards ?? [];
  const unfinished = rewards.filter((reward) => reward.status === "pending" || reward.status === "processing" || reward.status === "blocked");
  const expiryWindows = rewards.map((reward) => reward.expiresAt);
  return {
    enrollment, planned: rewards.length, succeeded: rewards.filter((reward) => reward.status === "succeeded").length,
    pending: unfinished.length, blocked: rewards.filter((reward) => reward.status === "blocked").length,
    canceled: rewards.filter((reward) => reward.status === "canceled").length,
    nextStartsAt: unfinished.length > 0 ? Math.min(...unfinished.map((reward) => reward.startsAt)) : null,
    endsAt: expiryWindows.length > 0 && expiryWindows.every((expiry) => expiry !== null) ? Math.max(...expiryWindows) : null,
  };
}
