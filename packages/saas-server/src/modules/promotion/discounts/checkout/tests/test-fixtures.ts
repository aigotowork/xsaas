import type { CheckoutDiscountContext } from "../contracts";
import type { CheckoutDiscountOffer } from "../policy";
import { checkoutDiscountRevisionId } from "../policy";
import type { CouponTerms, DiscountResource, PromotionCodeTerms } from "../../resources/contracts";

export const NOW = 1_800_000_000_000;
const SCOPE = { provider: "stripe", accountId: "acct_checkout", mode: "test" } as const;

export function checkoutContext(): CheckoutDiscountContext {
  return { target: { workspaceId: "personal-workspace" }, actorId: "buyer",
    actor: { userId: "buyer", verified: true, suspended: false, personalWorkspaceId: "personal-workspace" },
    registeredAt: NOW - 1000, scope: SCOPE, productRef: { id: "example-yearly", revision: 3 }, productId: "prod_example", priceId: "price_example",
    price: { amountMinor: 9000, currency: "usd", interval: "year" }, quantity: 2, customerId: "cus_buyer" };
}

export function checkoutOffer({ code = false, discount = { kind: "percent", basisPoints: 2500 } }: {
  code?: boolean; discount?: CouponTerms["discount"];
} = {}): CheckoutDiscountOffer {
  const revisionId = checkoutDiscountRevisionId({ campaignId: "campaign", revision: 1, ruleKey: "discount" });
  const coupon = resource({ operationId: "coupon-operation", revisionId, terms: {
    kind: "coupon", discount, duration: { kind: "once" },
    productIds: ["prod_example"], maxRedemptions: null, redeemBy: null,
  } });
  const selected = code ? resource({ operationId: "code-operation", revisionId, terms: {
    kind: "promotion_code", couponResourceId: coupon.operationId, code: "SAVE", customerId: null, expiresAt: null,
    maxRedemptions: null, firstTimeTransaction: true, minimumAmountMinor: 1000, minimumAmountCurrency: "usd",
  } }) : coupon;
  const rule: CheckoutDiscountOffer["rule"] = { key: "discount", kind: "checkout_discount", conditions: { verifiedOnly: true, personalOnly: true,
    productRefs: [checkoutContext().productRef] }, combinesWithReferral: false,
  checkoutDiscount: { resourceOperationId: selected.operationId, sessionGraceSeconds: 3600 } };
  return { state: "active", campaign: { campaignId: "campaign", revision: 1, publishedAt: NOW - 1000, name: "Example", startsAt: NOW - 1000, endsAt: NOW + 1000,
    limits: { campaignClaims: 10, userClaims: 3, userPeriodClaims: 3, budgetUnits: 0 }, rules: [rule] }, rule, resource: selected, coupon };
}

export function checkoutResourceLimitOffers({ expiresAt = null, redeemBy = null }: {
  expiresAt?: number | null; redeemBy?: number | null;
} = {}): CheckoutDiscountOffer[] {
  const base = checkoutOffer();
  const coupon = resource({ operationId: "limit-coupon-operation", revisionId: base.coupon.revisionId, terms: {
    kind: "coupon", discount: { kind: "percent", basisPoints: 2500 }, duration: { kind: "once" },
    productIds: [checkoutContext().productId], maxRedemptions: 2, redeemBy,
  } });
  const offers = ["A", "B", "C"].map((suffix): CheckoutDiscountOffer => {
    const ruleKey = `limit-${suffix}`;
    const revisionId = checkoutDiscountRevisionId({ campaignId: base.campaign.campaignId, revision: 1, ruleKey });
    const selected = resource({ operationId: `limit-code-${suffix}`, revisionId, terms: {
      kind: "promotion_code", couponResourceId: coupon.operationId, code: `LIMIT-${suffix}`, customerId: null,
      expiresAt, maxRedemptions: 1, firstTimeTransaction: false, minimumAmountMinor: null, minimumAmountCurrency: null,
    } });
    selected.providerObjectId = `promo_limit_${suffix}`;
    selected.providerSnapshot = { ...selected.providerSnapshot!, objectId: selected.providerObjectId };
    const rule = { ...base.rule, key: ruleKey, checkoutDiscount: { resourceOperationId: selected.operationId, sessionGraceSeconds: 3600 } };
    return { state: "active", campaign: { ...base.campaign, endsAt: NOW + 60_000,
      limits: { campaignClaims: 10, userClaims: 10, userPeriodClaims: 10, budgetUnits: 0 } }, rule, resource: selected, coupon };
  });
  const rules = offers.map((offer) => offer.rule);
  return offers.map((offer) => ({ ...offer, campaign: { ...offer.campaign, rules } }));
}

function resource({ operationId, revisionId, terms }: { operationId: string; revisionId: string; terms: CouponTerms | PromotionCodeTerms }): DiscountResource {
  const objectId = terms.kind === "coupon" ? "coupon_remote" : "promo_remote";
  const couponId = terms.kind === "coupon" ? null : "coupon_remote";
  return { operationId, accountId: SCOPE.accountId, mode: SCOPE.mode, requestKey: operationId, revisionId, kind: terms.kind,
    couponResourceId: terms.kind === "promotion_code" ? terms.couponResourceId : null,
    specification: { terms, source: "create", importObjectId: null, couponId }, providerIdempotencyKey: operationId,
    providerObjectId: objectId, desiredState: "enabled", status: "ready", providerSnapshot: { scope: SCOPE, objectId,
      terms: terms.kind === "coupon" ? terms : { ...terms, couponId: "coupon_remote" }, active: true, timesRedeemed: 0, operationId, revisionId },
    firstAttemptAt: NOW, lastError: null, leaseToken: null, leaseUntil: null, createdAt: NOW, updatedAt: NOW, verifiedAt: NOW, version: 1 };
}
