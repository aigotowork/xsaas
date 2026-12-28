/** @aiPurpose User-scoped referral codes and masked invitation history backed by D1. */
import "server-only";
import type { PromotionActor, PromotionResult } from "../contracts";
import type { PromotionReferralsService, ReferralCode } from "./contracts";

import type { PromotionReferralsDependencies, StoredReferralCode } from "./ports";

const CODE_ALLOCATION_ATTEMPTS = 3;

/** @aiPurpose Construct authenticated referral operations. @aiUsage Resolve actor from auth and its fixed personal workspace; never accept it from request input. */
export function createPromotionReferralsService({ repo, now, newId }: PromotionReferralsDependencies): PromotionReferralsService {
  return { getMyCode, getMySummary, listMyReferrals };


  async function getMyCode({ actor }: { actor: PromotionActor }): Promise<PromotionResult<ReferralCode>> {
    const code = await getCode({ actor, includeRevoked: false });
    return code.ok ? { ok: true, value: { code: code.value.code, createdAt: code.value.createdAt } } : code;
  }

  async function getCode({ actor, includeRevoked }: { actor: PromotionActor; includeRevoked: boolean }): Promise<PromotionResult<StoredReferralCode>> {
    const failure = await repo.actorFailure(actor);
    if (failure) {
      return { ok: false, error: failure };
    }
    for (let attempt = 0; attempt < CODE_ALLOCATION_ATTEMPTS; attempt++) {
      await repo.allocateCode({ actor, referralCodeId: newId(), code: newId(), now: now() });
      const record = await repo.readCode({ userId: actor.userId });
      if (record) {
        if ((!includeRevoked && record.revokedAt !== null) || record.workspaceId !== actor.personalWorkspaceId) {
          return { ok: false, error: { code: "not_eligible" } };
        }
        return { ok: true, value: record };
      }
    }
    return { ok: false, error: { code: "not_ready" } };
  }

  async function getMySummary({ actor }: { actor: PromotionActor }) {
    const code = await getCode({ actor, includeRevoked: true });
    if (!code.ok) {
      return code;
    }
    const counts = await repo.counts({ userId: actor.userId });
    return { ok: true as const, value: { code: code.value.code, codeActive: code.value.revokedAt === null, registered: counts?.registered ?? 0, verified: counts?.verified ?? 0 } };
  }

  async function listMyReferrals({ actor, page }: Parameters<PromotionReferralsService["listMyReferrals"]>[0]) {
    if (await repo.actorFailure(actor)) {
      return { items: [], nextCursor: null };
    }
    return repo.list({ actor, page });
  }
}
