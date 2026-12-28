/** @aiPurpose Select and retain browser referral candidates separately from immutable account attribution. */
import "server-only";
import type { PromotionReferralCandidates } from "./contracts";
import type { ReferralCandidateStore } from "./ports";
import type { PromotionReferralsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { normalizeReferralCode, selectReferralCandidate } from "./rules";

export function createPromotionReferralCandidates({ codes, store, now }: {
  codes: Pick<PromotionReferralsRepo, "isLiveCode">;
  store: ReferralCandidateStore;
  now: () => number;
}): PromotionReferralCandidates {
  return {
    async read(input: Parameters<PromotionReferralCandidates["read"]>[0] = {}) {
      const explicitCode = input?.explicitCode;
      const candidate = explicitCode === undefined ? await store.read() : null;
      return selectReferralCandidate({ explicitCode, candidate, now: now() });
    },
    async capture({ code, explicit = false }) {
      const normalized = normalizeReferralCode(code);
      if (!normalized || !(await codes.isLiveCode({ code: normalized }))) {
        return false;
      }
      if (!explicit) {
        const existingCode = selectReferralCandidate({ candidate: await store.read(), now: now() });
        if (existingCode && await codes.isLiveCode({ code: existingCode })) {
          return true;
        }
      }
      await store.write({ code: normalized, capturedAt: now() });
      return true;
    },
  };
}
