/** @aiPurpose Exercise restart recovery, independent gifts and fixed recipient/verification terms through the native service. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PromotionActor, PromotionClaimInput, PromotionClaimReceipt, PromotionFailureCode, PromotionResult, PromotionReward } from "../contracts";
import type { OnboardingEnrollment, OnboardingOffer } from "./contracts";
import type { StoredOnboardingRegistration } from "./ports";
import type { OnboardingRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createPromotionOnboardingService } from "./service";

vi.mock("server-only", () => ({}));

const anchor = Date.UTC(2026, 10, 1, 12);
const actor: PromotionActor = { userId: "new-account", personalWorkspaceId: "new-personal", verified: true, suspended: false };
let registration: StoredOnboardingRegistration | null;
let enrollments: OnboardingEnrollment[];
let calls: PromotionClaimInput[];
let failure: PromotionFailureCode | null;
let spaceReady: boolean;
let loseCompletion: boolean;
let interruptRule: string | null;
let coreReceipts: Map<string, PromotionClaimReceipt>;
let store: OnboardingRepo;

beforeEach(() => {
  registration = {
    registrationId: "registration-fact", userId: actor.userId, method: "password", registeredAt: anchor - 1000,
    verifiedAt: anchor, personalWorkspaceId: null, referrerUserId: null, referrerWorkspaceId: null,
    referralCode: null, processedAt: null, verified: true, suspended: false, offersJson: [offer("onboarding")],
  };
  enrollments = [];
  calls = [];
  coreReceipts = new Map();
  failure = null;
  spaceReady = true;
  loseCompletion = false;
  interruptRule = null;
  store = {
    readRegistration: async () => registration && structuredClone(registration),
    async saveEnrollments(input) {
      if (registration) {
        registration.personalWorkspaceId ??= input.workspaceId;
      }
      for (const item of input.enrollments) {
        if (!enrollments.some((row) => row.campaignId === item.campaignId && row.ruleKey === item.ruleKey)) {
          enrollments.push({ ...item, enrollmentId: `enrollment-${enrollments.length}`, claimId: null, rejectionCode: null });
        }
      }
    },
    listEnrollments: async ({ userId }) => structuredClone(enrollments.filter((item) => item.userId === userId)),
    async recordRejection({ enrollmentId, code }) {
      const row = enrollments.find((item) => item.enrollmentId === enrollmentId);
      if (row) {
        row.rejectionCode = code;
      }
    },
    async complete({ now }) {
      if (loseCompletion) {
        loseCompletion = false;
        throw new Error("Completion response lost");
      }
      if (registration) {
        registration.processedAt = now;
      }
    },
    touch: async () => {},
    listPending: async ({ limit }) => registration?.processedAt === null ? [actor.userId].slice(0, limit) : [],
  };
});

describe("durable onboarding recovery", () => {
  test("no-referral first verification admits a fixed welcome target and repeats do not re-admit", async () => {
    const service = create();
    expect(await service.processVerifiedAccount({ userId: actor.userId })).toMatchObject({ ok: true, value: { pending: false } });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ target: { userId: actor.userId, workspaceId: actor.personalWorkspaceId },
      source: { kind: "onboarding", sourceId: "registration-fact" }, enrollmentId: "enrollment-0" });
    expect(enrollments[0].startsAt).toBe(anchor);
    await create().processVerifiedAccount({ userId: actor.userId, now: anchor + 90_000 });
    expect(calls).toHaveLength(1);
    expect(enrollments).toHaveLength(1);
  });

  test("a lost post-commit completion replays the original claim key after restart", async () => {
    loseCompletion = true;
    await expect(create().processVerifiedAccount({ userId: actor.userId })).rejects.toThrow("Completion response lost");
    await create().processVerifiedAccount({ userId: actor.userId, now: anchor + 10 * 86_400_000 });
    expect(calls).toHaveLength(2);
    expect(calls[0].requestKey).toBe(calls[1].requestKey);
    expect(coreReceipts.size).toBe(1);
    expect(enrollments[0]).toMatchObject({ startsAt: anchor, campaignRevision: 4 });
  });

  test("a missing personal workspace stays recoverable without moving the first-verification anchor", async () => {
    spaceReady = false;
    expect(await create().processVerifiedAccount({ userId: actor.userId })).toMatchObject({ ok: true, value: { pending: true } });
    expect(enrollments).toHaveLength(0);
    spaceReady = true;
    expect(await create().recover({ now: anchor + 3 * 86_400_000 })).toEqual({ examined: 1, completed: 1, pending: 0, failed: 0 });
    expect(enrollments[0].startsAt).toBe(anchor);
  });

  test.each(["disabled", "not_active", "not_ready"] as const)("%s retains the immutable enrollment for a later retry", async (code) => {
    failure = code;
    expect(await create().processVerifiedAccount({ userId: actor.userId })).toMatchObject({ ok: true, value: { pending: true } });
    expect(registration?.processedAt).toBeNull();
    failure = null;
    await create().recover({ now: anchor + 1000 });
    expect(coreReceipts.size).toBe(1);
    expect(enrollments).toHaveLength(1);
  });

  test.each(["budget_exhausted", "limit_reached", "not_eligible", "already_claimed", "not_found", "invalid_input", "target_mismatch", "request_conflict"] as const)("permanent %s refusal is explicit and cannot create a new enrollment", async (code) => {
    failure = code;
    await create().processVerifiedAccount({ userId: actor.userId });
    expect(enrollments[0]).toMatchObject({ claimId: null, rejectionCode: code });
    expect(await create().recover({})).toEqual({ examined: 0, completed: 0, pending: 0, failed: 0 });
    failure = null;
    await create().processVerifiedAccount({ userId: actor.userId, now: anchor + 90 * 86_400_000 });
    expect(calls).toHaveLength(1);
    expect(coreReceipts.size).toBe(0);
    expect(enrollments).toHaveLength(1);
    expect(enrollments[0]).toMatchObject({ claimId: null, rejectionCode: code });
  });

  test.each([
    { state: "suspended", patch: { suspended: true }, code: "suspended" },
    { state: "canonical unverified", patch: { verified: false }, code: "unverified" },
    { state: "missing verification fact", patch: { verifiedAt: null }, code: "unverified" },
    { state: "snapshot not yet fixed", patch: { offersJson: null }, code: "unverified" },
  ] as const)("$state stays outside admission and can resume after its guard clears", async ({ patch, code }) => {
    if (!registration) {
      throw new Error("Missing fixture");
    }
    const original = structuredClone(registration);
    Object.assign(registration, patch);
    const touched = vi.spyOn(store, "touch");
    expect(await create().processVerifiedAccount({ userId: actor.userId })).toEqual({ ok: false, error: { code } });
    expect(touched).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
    expect(enrollments).toHaveLength(0);
    registration = original;
    expect(await create().processVerifiedAccount({ userId: actor.userId })).toMatchObject({ ok: true, value: { pending: false } });
    expect(coreReceipts.size).toBe(1);
  });

  test("PB-WELCOME-01: empty first-verification snapshot completes without late campaign opt-in", async () => {
    if (!registration) {
      throw new Error("Missing fixture");
    }
    registration.offersJson = [];
    const service = create();
    await service.processVerifiedAccount({ userId: actor.userId });
    const completedAt = registration.processedAt;
    expect(completedAt).toBe(anchor);
    expect(calls).toHaveLength(0);
    for (const now of [anchor + 1, anchor + 7 * 86_400_000, anchor + 90 * 86_400_000]) {
      expect(await service.processVerifiedAccount({ userId: actor.userId, now })).toMatchObject({ ok: true, value: { enrollments: [], claims: [], pending: false } });
    }
    expect(registration.processedAt).toBe(completedAt);
    expect(coreReceipts.size).toBe(0);
  });

  test("PB-RECOVERY-01: first claim survives a later sibling failure and resumes with both original keys", async () => {
    if (!registration) {
      throw new Error("Missing fixture");
    }
    registration.referrerUserId = "inviter";
    registration.referrerWorkspaceId = "inviter-personal";
    registration.offersJson = [offer("onboarding"), offer("referral_registration")];
    interruptRule = "referral_registration";
    await expect(create().processVerifiedAccount({ userId: actor.userId })).rejects.toThrow("Second admission interrupted");
    expect(coreReceipts.size).toBe(1);
    expect(registration.processedAt).toBeNull();
    const [firstKey, secondKey] = calls.map((input) => input.requestKey);
    await create().recover({ now: anchor + 10 * 86_400_000 });
    expect(calls.map((input) => input.requestKey)).toEqual([firstKey, secondKey, firstKey, secondKey]);
    expect(coreReceipts.size).toBe(2);
    expect(enrollments).toHaveLength(2);
    expect(new Set(calls.map((input) => input.requestKey)).size).toBe(2);
    expect(enrollments.every((item) => item.claimId !== null && item.startsAt === anchor)).toBe(true);
  });

  test("PB-RECOVERY-01: one user's failed read does not stop another user's bounded recovery", async () => {
    store.listPending = vi.fn(async () => ["unavailable-user", actor.userId]);
    const originalRead = store.readRegistration;
    store.readRegistration = async ({ userId }) => {
      if (userId === "unavailable-user") {
        throw new Error("Temporary primary read failure");
      }
      return originalRead({ userId });
    };
    expect(await create().recover({ limit: 2 })).toEqual({ examined: 2, completed: 1, pending: 0, failed: 1 });
    expect(store.listPending).toHaveBeenCalledWith({ limit: 2 });
    expect(coreReceipts.size).toBe(1);
  });

  test.each([0, -1, 1.5, 101, Number.NaN])("recovery limit %s refuses before any store scan", async (limit) => {
    const scan = vi.spyOn(store, "listPending");
    await expect(create().recover({ limit })).rejects.toThrow("Invalid onboarding recovery limit");
    expect(scan).not.toHaveBeenCalled();
  });

  test("an existing account without a durable new-registration fact cannot be enrolled", async () => {
    registration = null;
    expect(await create().processVerifiedAccount({ userId: actor.userId })).toEqual({ ok: false, error: { code: "not_found" } });
    expect(calls).toHaveLength(0);
  });

  test("compatible referral awards fix the referrer's personal target and payment terms do not grant at registration", async () => {
    if (!registration) {
      throw new Error("Missing fixture");
    }
    Object.assign(registration, { referrerUserId: "referrer", referrerWorkspaceId: "referrer-personal", referralCode: "opaque-code",
      offersJson: [offer("onboarding"), offer("referral_registration"), offer("referral_payment")] });
    await create().processVerifiedAccount({ userId: actor.userId });
    expect(calls).toHaveLength(2);
    expect(calls[1].target).toEqual({ userId: "referrer", workspaceId: "referrer-personal" });
    expect(enrollments).toHaveLength(3);
    const payment = await create().getReferralPaymentEnrollments({ buyerUserId: actor.userId });
    expect(payment).toHaveLength(1);
    expect(payment[0]).toMatchObject({ buyerWorkspaceId: actor.personalWorkspaceId,
      enrollment: { sourceKind: "payment", claimId: null, startsAt: anchor, paymentsUntil: anchor + 90 * 86_400_000 }, revision: { revision: 4 } });
    expect(payment[0].enrollment.paymentsUntil).toBeGreaterThan(payment[0].revision.endsAt);
  });

  test("progress reads persisted occurrences and rejects another account's enrollment", async () => {
    await create().processVerifiedAccount({ userId: actor.userId });
    const receipt = coreReceipts.values().next().value;
    if (!receipt) {
      throw new Error("Missing receipt");
    }
    receipt.rewards = [reward({ status: "succeeded", occurrence: 0 }), reward({ status: "pending", occurrence: 1 }), reward({ status: "blocked", occurrence: 2 })];
    expect(await create().getEnrollmentProgress({ actor, enrollmentId: enrollments[0].enrollmentId })).toMatchObject({
      planned: 3, succeeded: 1, pending: 2, blocked: 1, canceled: 0, nextStartsAt: anchor + 86_400_000, endsAt: anchor + 3 * 86_400_000,
    });
    expect(await create().getEnrollmentProgress({ actor: { ...actor, userId: "another" }, enrollmentId: enrollments[0].enrollmentId })).toBeNull();
    expect(await create().listMyProgress({ actor })).toMatchObject([{ planned: 3, succeeded: 1 }]);
  });

  test.each([
    { status: "pending" as const, succeeded: 0, pending: 1, blocked: 0, canceled: 0 },
    { status: "processing" as const, succeeded: 0, pending: 1, blocked: 0, canceled: 0 },
    { status: "blocked" as const, succeeded: 0, pending: 1, blocked: 1, canceled: 0 },
    { status: "succeeded" as const, succeeded: 1, pending: 0, blocked: 0, canceled: 0 },
    { status: "canceled" as const, succeeded: 0, pending: 0, blocked: 0, canceled: 1 },
  ])("PB-WELCOME-02: $status progress follows persisted delivery rather than elapsed time", async ({ status, ...counts }) => {
    await create().processVerifiedAccount({ userId: actor.userId });
    const receipt = coreReceipts.values().next().value;
    if (!receipt) {
      throw new Error("Missing receipt");
    }
    receipt.rewards = [reward({ status, occurrence: 7 })];
    expect(await create().getEnrollmentProgress({ actor, enrollmentId: enrollments[0].enrollmentId })).toMatchObject({
      planned: 1, ...counts, nextStartsAt: counts.pending ? anchor + 7 * 86_400_000 : null,
    });
  });

  test("PB-WELCOME-02: progress before admission cannot fabricate a planned or credited balance", async () => {
    failure = "not_ready";
    await create().processVerifiedAccount({ userId: actor.userId });
    expect(await create().getEnrollmentProgress({ actor, enrollmentId: enrollments[0].enrollmentId })).toMatchObject({
      planned: 0, succeeded: 0, pending: 0, blocked: 0, canceled: 0, nextStartsAt: null, endsAt: null,
    });
  });
});

function create() {
  return createPromotionOnboardingService({ repo: store, now: () => anchor,
    ensureWorkspace: async () => spaceReady ? { id: actor.personalWorkspaceId } : null,
    claims: {
      async claim(input): Promise<PromotionResult<PromotionClaimReceipt>> {
        calls.push(input);
        const prior = coreReceipts.get(input.requestKey);
        if (prior) {
          return { ok: true, value: { ...prior, replayed: true } };
        }
        if (interruptRule === input.ruleKey) {
          interruptRule = null;
          throw new Error("Second admission interrupted");
        }
        if (failure) {
          return { ok: false, error: { code: failure } };
        }
        const claimId = `claim-${coreReceipts.size}`;
        const receipt: PromotionClaimReceipt = { claim: {
          claimId, campaignId: input.campaignId, campaignRevision: 4, ruleKey: input.ruleKey,
          actorUserId: input.actor.userId, target: input.target, source: input.source,
          periodKey: input.periodKey, requestKey: input.requestKey, createdAt: input.now ?? anchor,
        }, rewards: [], replayed: false };
        coreReceipts.set(input.requestKey, receipt);
        const row = enrollments.find((item) => item.enrollmentId === input.enrollmentId);
        if (row) {
          row.claimId = claimId;
        }
        return { ok: true, value: receipt };
      },
      getMine: async ({ claimId }) => [...coreReceipts.values()].find((receipt) => receipt.claim.claimId === claimId) ?? null,
    },
  });
}

function offer(kind: "onboarding" | "referral_registration" | "referral_payment"): OnboardingOffer {
  return { campaignId: `campaign-${kind}`, campaignRevision: 4, ruleKey: kind, terms: {
    name: "Configured gift", startsAt: anchor - 1000, endsAt: anchor + 604_800_000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1000 },
    rules: [{ key: kind, kind, combinesWithReferral: true, conditions: { verifiedOnly: true, personalOnly: true },
      ...(kind === "referral_payment" ? { referralPayment: {
        paymentWindowSeconds: 90 * 86_400, firstPayments: 3, waitingSeconds: 0, combinesWithDiscount: true,
        productRefs: [], reward: { kind: "fixed_package" as const,
          terms: { packageRef: { id: "configured-package", revision: 1 }, quantity: 1, budgetUnits: 10, delaySeconds: 0 } },
      } } : {}),
    }],
  } };
}

function reward({ status, occurrence }: { status: PromotionReward["status"]; occurrence: number }): PromotionReward {
  return { rewardId: `reward-${occurrence}`, claimId: "claim-0", campaignId: "campaign-onboarding", campaignRevision: 4,
    ruleKey: "onboarding", source: { kind: "onboarding", sourceId: "registration-fact" },
    target: { userId: actor.userId, workspaceId: actor.personalWorkspaceId }, packageRef: { id: "configured-package", revision: 1 },
    quantity: 1, budgetUnits: 10, startsAt: anchor + occurrence * 86_400_000,
    expiresAt: anchor + (occurrence + 1) * 86_400_000, status, createdAt: anchor };
}
