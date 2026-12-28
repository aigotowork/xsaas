/** @aiPurpose Compose independent Promotion capabilities at request or task boundaries. */
import "server-only";
import { env } from "cloudflare:workers";
import { createDatabaseClient, getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { requireApplicationBilling } from "../billing/application";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createPromotionCampaignsService, validateCampaignPackage } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { createPromotionClaimsService } from "@xsaas/saas-server/modules/promotion/claims/index.ts";
import { createPromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/index.ts";
import { createPromotionCheckInsService } from "@xsaas/saas-server/modules/promotion/check-ins/index.ts";
import { createPromotionOnboardingService } from "@xsaas/saas-server/modules/promotion/onboarding/index.ts";
import { createPromotionReferralsService } from "@xsaas/saas-server/modules/promotion/referrals/index.ts";
import { createLegacyCheckoutService, resolveCheckoutDiscountActor } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import type { CheckoutDatabase } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createD1PromotionCampaignRepo, createD1PromotionClaimsRepo, createD1PromotionCodesRepo, createD1OnboardingRepo, createD1PromotionReferralsRepo, createD1CheckoutOfferRepo, createD1DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationDiscountResourcesService, resolveApplicationLegacyCheckoutProduct } from "./discounts";
import { createCheckoutDiscountComposition } from "./checkout";
import { createApplicationPersonalWorkspaceService } from "../teams/workspaces";

export function createApplicationPromotionCampaigns({ db = getDB(), now = Date.now }: { db?: ReturnType<typeof getDB>; now?: () => number } = {}) {
  const registry = requireApplicationBilling().getCatalogRegistry();
  const resources = createD1DiscountResourcesRepo({ database: db.$client });
  return createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db, now }), now,
    validatePackage: ({ reward }) => validateCampaignPackage({ reward, registry }),
    validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: resources.get }),
  });
}

export function createApplicationPromotionClaims({ database = env.D1_DB, db, now = Date.now, admissionsEnabled = () => getServerConfig().switches.promotionAdmissions }: {
  database?: D1Database; db?: ReturnType<typeof getDB>; now?: () => number; admissionsEnabled?: () => boolean | Promise<boolean>;
} = {}) {
  return createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: db?.$client ?? database.withSession("first-primary") }), now, admissionsEnabled, newId: createRandomId });
}

export function createApplicationPromotionCodes({ database = env.D1_DB, db = createDatabaseClient({ session: database.withSession("first-primary") }), now = Date.now }: { database?: D1Database; db?: ReturnType<typeof getDB>; now?: () => number } = {}) {
  return createPromotionCodesService({ repo: createD1PromotionCodesRepo({ database: db.$client, now }),
    claims: createApplicationPromotionClaims({ database, db, now }), now, newId: createRandomId });
}

export function createApplicationPromotionCheckIns({ database = env.D1_DB, db = createDatabaseClient({ session: database.withSession("first-primary") }), now = Date.now }: { database?: D1Database; db?: ReturnType<typeof getDB>; now?: () => number } = {}) {
  return createPromotionCheckInsService({ campaigns: createApplicationPromotionCampaigns({ db, now }),
    claims: createApplicationPromotionClaims({ database, db, now }), now });
}

export function createApplicationPromotionOnboarding({ database, db = database ? createDatabaseClient({ session: database.withSession("first-primary") }) : getDB(), now = Date.now }: {
  db?: ReturnType<typeof getDB>; database?: D1Database; now?: () => number;
} = {}) {
  const workspaces = createApplicationPersonalWorkspaceService({ db, now: () => new Date(now()) });
  return createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db }), claims: createApplicationPromotionClaims({ database, db, now }),
    ensureWorkspace: workspaces.ensurePersonalWorkspace, now });
}

export function createApplicationPromotionReferrals({ db = getDB(), now = Date.now }: { db?: ReturnType<typeof getDB>; now?: () => number } = {}) {
  return createPromotionReferralsService({ repo: createD1PromotionReferralsRepo({ database: db.$client }), now, newId: createRandomId });
}

export function createApplicationCheckoutDiscountService({ db = getDB(), now = Date.now }: { db?: CheckoutDatabase; now?: () => number } = {}) {
  return createCheckoutDiscountComposition({ db, now, admissionsEnabled: () => getServerConfig().switches.promotionAdmissions,
    resources: () => createApplicationDiscountResourcesService({ database: db.$client }),
  });
}

export function createApplicationLegacyCheckoutService({ db = getDB(), now = Date.now() }: { db?: ReturnType<typeof getDB>; now?: number } = {}) {
  return createLegacyCheckoutService({ discounts: createApplicationCheckoutDiscountService({ db, now: () => now }),
    resolveActor: (input) => resolveCheckoutDiscountActor({ ...input, repo: createD1CheckoutOfferRepo({ db }) }), resolveProduct: resolveApplicationLegacyCheckoutProduct,
    billingConfig: () => requireApplicationBilling().getProviderConfiguration(), now: () => now });
}
