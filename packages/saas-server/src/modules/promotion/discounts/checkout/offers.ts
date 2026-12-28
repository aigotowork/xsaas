/** @aiPurpose Read bounded native discount offers and verify their original provider resources. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { CheckoutOfferRepo, DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { DiscountResourcesService } from "../resources/contracts";
import type { CheckoutDiscountContext } from "./contracts";
import type { CheckoutDiscountOffer } from "./policy";
import { validateCheckoutCampaignResource } from "./policy";
import type { PromotionRule } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { promotionConditionsFailure } from "@xsaas/saas-server/modules/promotion/claims/policy.ts";

const MAX_CHECKOUT_CANDIDATES = 100;

export async function validateCheckoutDiscountPublication({ campaignId, revision, rule, now, readResource }: {
  campaignId: string; revision: number; rule: PromotionRule; now: number;
  readResource: Pick<DiscountResourcesRepo, "get">["get"];
}): Promise<boolean> {
  if (!rule.checkoutDiscount) {
    return false;
  }
  const resource = await readResource({ operationId: rule.checkoutDiscount.resourceOperationId });
  const coupon = resource?.couponResourceId ? await readResource({ operationId: resource.couponResourceId }) : resource;
  return validateCheckoutCampaignResource({ campaignId, revision, rule, resource, coupon, now });
}

export async function resolveCheckoutDiscountActor({ actorId, repo }: { actorId: string; repo: Pick<CheckoutOfferRepo, "readActor"> }) {
  const user = await repo.readActor({ actorId });
  if (!user) {
    throw new ActionError("billing_product_not_for_sale", "discount_actor_missing");
  }
  return { actor: { userId: actorId, verified: user.verified, suspended: user.bannedAt !== null, personalWorkspaceId: user.workspaceId ?? "" }, registeredAt: user.createdAt.getTime() };
}

export function createCheckoutOfferReader({ repo, admissionsEnabled, resources: loadResources }: {
  repo: CheckoutOfferRepo;
  admissionsEnabled: () => boolean;
  resources: () => Promise<DiscountResourcesService>;
}): (context: CheckoutDiscountContext) => Promise<CheckoutDiscountOffer[]> {
  return loadOffers;
  async function loadOffers(context: CheckoutDiscountContext): Promise<CheckoutDiscountOffer[]> {
    if (!admissionsEnabled()) {
      return [];
    }
    const rows = await repo.listActiveCampaigns({ campaignId: context.selection?.campaignId, limit: MAX_CHECKOUT_CANDIDATES + 1 });
    if (rows.length > MAX_CHECKOUT_CANDIDATES) {
      throw new ActionError("billing_product_not_for_sale", "discount_campaign_scan_limit");
    }
    const candidates = rows.flatMap((row) => row.terms.rules.filter((rule) => checkoutRuleMatches({ rule, context }))
      .map((rule) => ({ row, rule })));
    if (candidates.length > MAX_CHECKOUT_CANDIDATES) {
      throw new ActionError("billing_product_not_for_sale", "discount_offer_scan_limit");
    }
    if (!candidates.length) {
      return [];
    }
    const resources = await loadResources();
    const offers: CheckoutDiscountOffer[] = [];
    const code = context.selection?.code?.trim().toLowerCase();
    for (const candidate of candidates) {
      const offer = await syncCheckoutOffer({ ...candidate, resources, code });
      if (offer) {
        offers.push(offer);
      }
    }
    return offers;
  }
}

function checkoutRuleMatches({ rule, context }: { rule: PromotionRule; context: CheckoutDiscountContext }): boolean {
  return rule.kind === "checkout_discount" && !!rule.checkoutDiscount
    && (!context.selection?.ruleKey || context.selection.ruleKey === rule.key)
    && !promotionConditionsFailure({ conditions: rule.conditions, registeredAt: context.registeredAt, productRef: context.productRef });
}

async function syncCheckoutOffer({ row, rule, resources, code }: {
  row: Awaited<ReturnType<CheckoutOfferRepo["listActiveCampaigns"]>>[number];
  rule: PromotionRule; resources: DiscountResourcesService; code: string | undefined;
}): Promise<CheckoutDiscountOffer | null> {
  const existing = await resources.get({ operationId: rule.checkoutDiscount!.resourceOperationId });
  if (!existing) {
    throw new ActionError("billing_product_not_for_sale", "discount_resource_missing");
  }
  const terms = existing.specification.terms;
  if (code ? terms.kind !== "promotion_code" || terms.code.toLowerCase() !== code : terms.kind !== "coupon") {
    return null;
  }
  const synced = await resources.sync({ operationId: existing.operationId });
  if (!synced.ok) {
    throw new ActionError("billing_provider_unavailable", `discount_${synced.error.code}`);
  }
  const couponResult = synced.value.couponResourceId ? await resources.sync({ operationId: synced.value.couponResourceId }) : synced;
  if (!couponResult.ok) {
    throw new ActionError("billing_provider_unavailable", `discount_${couponResult.error.code}`);
  }
  return { campaign: { ...row.terms, campaignId: row.campaignId, revision: row.revision, publishedAt: row.publishedAt }, state: row.state, rule, resource: synced.value, coupon: couponResult.value };
}
