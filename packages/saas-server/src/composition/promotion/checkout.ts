/** @aiPurpose Compose checkout discounts from explicit invocation resources and provider capabilities. */
import "server-only";
import type Stripe from "stripe";
import { createCheckoutDiscountService, createCheckoutOfferReader } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { createDiscountResourcesService, createStripeDiscountResourcesProvider, type DiscountResourcesService } from "@xsaas/saas-server/modules/promotion/discounts/resources/index.ts";
import { createD1CheckoutAdmissionRepo, createD1CheckoutOfferRepo, createD1DiscountResourcesRepo, type CheckoutDatabase } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export function createCheckoutDiscountComposition({ db, now, admissionsEnabled, resources }: {
  db: CheckoutDatabase;
  now: () => number;
  admissionsEnabled: () => boolean;
  resources: () => Promise<DiscountResourcesService>;
}) {
  return createCheckoutDiscountService({
    repo: createD1CheckoutAdmissionRepo({ db }), now,
    loadOffers: createCheckoutOfferReader({ repo: createD1CheckoutOfferRepo({ db }), admissionsEnabled, resources }),
  });
}

export async function createDiscountResourcesComposition({ database, stripe }: {
  database: D1Database | D1DatabaseSession;
  stripe: Stripe;
}): Promise<DiscountResourcesService> {
  return createDiscountResourcesService({
    repo: createD1DiscountResourcesRepo({ database: "withSession" in database ? database.withSession("first-primary") : database }),
    provider: await createStripeDiscountResourcesProvider({ stripe }),
    now: Date.now, newId: () => crypto.randomUUID(),
  });
}
