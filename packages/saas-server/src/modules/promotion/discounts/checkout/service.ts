import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { selectCheckoutDiscount } from "./policy";
import type { CheckoutDiscountOffer } from "./policy";
import type { CheckoutDiscountContext, CheckoutDiscountService } from "./contracts";

import type { CheckoutAdmissionRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export function createCheckoutDiscountService({ repo, loadOffers, now }: {
  repo: CheckoutAdmissionRepo;
  loadOffers: (context: CheckoutDiscountContext) => Promise<CheckoutDiscountOffer[]>;
  now: () => number;
}): CheckoutDiscountService {
  const service: CheckoutDiscountService = {
    async preview(context) {
      const offers = await loadOffers(context);
      const usage = await repo.usage({ campaignIds: [...new Set(offers.map((offer) => offer.campaign.campaignId))], actorId: context.actorId });
      return selectCheckoutDiscount({ context, offers, usage, now: now() });
    },
    async getAdmission({ target, requestKey, requestPayload }) {
      const receipt = await repo.get({ scopeKey: targetKey(target), requestKey });
      if (receipt && receipt.requestPayload !== requestPayload) {
        throw new ActionError("billing_request_conflict", "discount_admission_conflict");
      }
      return receipt;
    },
    async admit({ context, requestKey, requestPayload }) {
      const existing = await service.getAdmission({ target: context.target, requestKey, requestPayload });
      if (existing) {
        return existing;
      }
      const decision = await service.preview(context);
      if (!decision.ok) {
        throw new ActionError("billing_product_not_for_sale", `discount_${decision.code}`);
      }
      const receipt = await repo.insert({ admission: {
        scopeKey: targetKey(context.target), requestKey, requestPayload, snapshot: decision.snapshot,
        checkoutContext: context, providerObjectId: null, createdAt: now(),
      } });
      if (!receipt) {
        throw new ActionError("billing_product_not_for_sale", "discount_limit_reached");
      }
      if (receipt.requestPayload !== requestPayload) {
        throw new ActionError("billing_request_conflict", "discount_admission_conflict");
      }
      return receipt;
    },
    async linkProvider(input) {
      if (!await repo.link(input)) {
        throw new ActionError("billing_provider_object_mismatch", "discount_provider_link_conflict");
      }
    },
  };
  return service;
}
