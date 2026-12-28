/** @aiPurpose Bind Auth's atomic registration/verification integration and Web attribution to current resources. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { parseCookies } from "better-auth/cookies";
import { readRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { runInBackground } from "@xsaas/saas-server/runtime/utils/async/run-in-background.ts";
import { createPromotionReferralCandidates } from "@xsaas/saas-server/modules/promotion/referrals/index.ts";
import { createWebReferralCandidateStore } from "./referral-candidates";
import { createD1PromotionAccountRepo, createD1PromotionReferralsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { PromotionAccountSelector, PromotionRegistrationInput } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";

export function createApplicationPromotionAccountFacts({ database, now = Date.now, newId = createRandomId,
  admissionsEnabled = () => getServerConfig().switches.promotionAdmissions, wakeOnboarding = wakeApplicationOnboarding,
}: { database: D1DatabaseSession; now?: () => number; newId?: () => string; admissionsEnabled?: () => boolean;
  wakeOnboarding?: (input: { userId: string }) => void;
}) {
  const repo = createD1PromotionAccountRepo({ database, now, newId });
  return {
    prepareRegistration(input: PromotionRegistrationInput) {
      return repo.prepareRegistration({ ...input, admissionsEnabled: admissionsEnabled() });
    },
    prepareEmailVerified(input: PromotionAccountSelector) {
      return repo.prepareEmailVerified({ ...input, admissionsEnabled: admissionsEnabled() });
    },
    async recordEmailVerified({ userId }: { userId: string }) {
      await repo.recordEmailVerified({ userId, admissionsEnabled: admissionsEnabled() });
      wakeOnboarding({ userId });
    },
  };
}

function wakeApplicationOnboarding({ userId }: { userId: string }) {
  runInBackground(import("./index").then(({ createApplicationPromotionOnboarding }) =>
    createApplicationPromotionOnboarding().processVerifiedAccount({ userId })));
}

export function createApplicationReferralCandidates({ headers }: { headers?: Headers } = {}) {
  return createPromotionReferralCandidates({ store: createWebReferralCandidateStore({
    headers, readToken: async (name) => parseCookies((await readRequestTransportHeaders()).get("cookie") ?? "").get(name),
  }), codes: createD1PromotionReferralsRepo({ database: getDB().$client }), now: Date.now });
}
