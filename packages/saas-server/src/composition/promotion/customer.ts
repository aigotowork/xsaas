/** @aiPurpose Assemble the personal Promotion facade and preserve cookie-only RSC read deduplication. */
import "server-only";
import { cache } from "react";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getCurrentSession } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { getBearerPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { assertAccountAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";
import { createPromotionCustomerService, createPromotionCustomerAccess } from "@xsaas/saas-server/modules/promotion/customer/index.ts";
import { createD1PromotionCustomerRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionCampaigns, createApplicationPromotionCheckIns, createApplicationPromotionCodes, createApplicationPromotionOnboarding, createApplicationPromotionReferrals } from "./index";
import { createApplicationPromotionRewards } from "./billing";

const readCookieActor = cache(() => createAccess().requireActor());

export function createApplicationPromotionCustomerService() {
  const db = getDB();
  const access = createAccess();
  return createPromotionCustomerService({
    access: { requireActor: access.requireActor, readActor: () => getBearerPrincipal() ? access.requireActor() : readCookieActor() },
    campaigns: createApplicationPromotionCampaigns({ db }), checkIns: createApplicationPromotionCheckIns({ db }),
    codes: createApplicationPromotionCodes({ db }), onboarding: createApplicationPromotionOnboarding({ db }),
    referrals: createApplicationPromotionReferrals({ db }), rewards: createApplicationPromotionRewards({ db }),
  });
}

function createAccess() {
  return createPromotionCustomerAccess({ repo: createD1PromotionCustomerRepo({ db: getDB() }), session: getCurrentSession, assertAudience: assertAccountAudience });
}
