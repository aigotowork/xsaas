import type { CampaignRevision, CampaignState, PromotionRule, PromotionUsage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { CouponTerms, DiscountResource } from "../resources/contracts";
import { discountResourceMatches, isDiscountResourceSnapshotUsable } from "../resources/policy";
import type { CheckoutDiscountContext, CheckoutDiscountPreview, CheckoutDiscountSnapshot } from "./contracts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import { promotionConditionsFailure } from "@xsaas/saas-server/modules/promotion/claims/policy.ts";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "@xsaas/saas-server/modules/promotion/queries/usage.ts";

const BASIS_POINTS_SCALE = 10_000n;

export const CHECKOUT_SESSION_MIN_SECONDS = 1800;
export const CHECKOUT_SESSION_MAX_SECONDS = 86400;
export const MAX_CHECKOUT_OPERATION_ID_LENGTH = 255;
export const CHECKOUT_PROVIDER_RETRY_HORIZON_MS = 23 * 60 * 60 * 1000;

export interface CheckoutDiscountOffer {
  campaign: CampaignRevision;
  state: CampaignState;
  rule: PromotionRule;
  resource: DiscountResource;
  coupon: DiscountResource;
}

/** Resource preparation and campaign selection use the same immutable rule identity. */
export function checkoutDiscountRevisionId(input: { campaignId: string; revision: number; ruleKey: string }): string {
  return JSON.stringify([input.campaignId, input.revision, input.ruleKey]);
}

/** Publication reads verified local resource facts and never initializes a provider client. */
export function validateCheckoutCampaignResource({ campaignId, revision, rule, resource, coupon, now }: {
  campaignId: string; revision: number; rule: PromotionRule; resource: DiscountResource | null; coupon: DiscountResource | null; now: number;
}): boolean {
  if (!resource || !coupon) {
    return false;
  }
  const scope: ProviderScope = { provider: "stripe", accountId: resource.accountId, mode: resource.mode };
  return checkoutResourceBindingReady({ campaignId, revision, rule, resource, coupon, scope })
    && isDiscountResourceSnapshotUsable({ snapshot: resource.providerSnapshot!, now })
    && isDiscountResourceSnapshotUsable({ snapshot: coupon.providerSnapshot!, now });
}

/** Both preview and admission evaluate this selector; explicit code never falls back to an automatic offer. */
export function selectCheckoutDiscount({ context, offers, usage = {}, now }: {
  context: CheckoutDiscountContext; offers: readonly CheckoutDiscountOffer[]; now: number;
  usage?: Record<string, PromotionUsage>;
}): CheckoutDiscountPreview {
  if (invalidCheckoutInput(context)) {
    return { ok: false, code: "invalid_input" };
  }
  const base = BigInt(context.price.amountMinor) * BigInt(context.quantity);
  if (base > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { ok: false, code: "invalid_input" };
  }
  const code = context.selection?.code?.trim().toLowerCase();
  if (context.selection?.code !== undefined && !code) {
    return { ok: false, code: "invalid_input" };
  }
  const matches = offers.filter((offer) => checkoutSelectionMatches({ context, offer, code }));
  if (!matches.length) {
    return code || context.selection?.campaignId || context.selection?.ruleKey
      ? { ok: false, code: "not_found" } : { ok: true, snapshot: null };
  }
  const decisions = matches.map((offer) => checkoutOfferDecision({ context, offer, now, baseAmountMinor: Number(base), usage }));
  const eligible = decisions.filter((decision) => decision.ok);
  if (eligible.length > 1) {
    return { ok: false, code: "ambiguous" };
  }
  if (!eligible.length && !context.selection && decisions.every((decision) => !decision.ok && ["not_active", "not_eligible", "limit_reached"].includes(decision.code))) {
    return { ok: true, snapshot: null };
  }
  return eligible[0] ?? decisions[0];
}

function invalidCheckoutInput(context: CheckoutDiscountContext): boolean {
  return !Number.isSafeInteger(context.quantity) || context.quantity < 1 || !Number.isSafeInteger(context.price.amountMinor)
    || context.price.amountMinor < 0
    || !/^[a-z]{3}$/.test(context.price.currency) || !context.actorId || (!!context.actor && context.actor.userId !== context.actorId);
}

function checkoutSelectionMatches({ context, offer, code }: {
  context: CheckoutDiscountContext; offer: CheckoutDiscountOffer; code: string | undefined;
}): boolean {
  const terms = offer.resource.specification.terms;
  return (!context.selection?.campaignId || offer.campaign.campaignId === context.selection.campaignId)
    && (!context.selection?.ruleKey || offer.rule.key === context.selection.ruleKey)
    && (code ? terms.kind === "promotion_code" && terms.code.toLowerCase() === code : terms.kind === "coupon");
}

function checkoutOfferDecision({ context, offer, now, baseAmountMinor, usage }: {
  context: CheckoutDiscountContext; offer: CheckoutDiscountOffer; now: number; baseAmountMinor: number;
  usage: Record<string, PromotionUsage>;
}): CheckoutDiscountPreview {
  const decision = evaluateOffer({ context, offer, now, baseAmountMinor });
  if (decision.ok && decision.snapshot) {
    const consumed = usage[offer.campaign.campaignId];
    if (consumed && (consumed.campaignClaims >= decision.snapshot.campaignClaimLimit || consumed.userClaims >= decision.snapshot.userClaimLimit
      || consumed.userPeriodClaims >= (decision.snapshot.userPeriodClaimLimit ?? decision.snapshot.userClaimLimit))) {
      return { ok: false as const, code: "limit_reached" as const };
    }
  }
  return decision;
}

export function stripeCheckoutDiscount(snapshot: CheckoutDiscountSnapshot | null | undefined): { coupon: string } | { promotion_code: string } | null {
  if (!snapshot) {
    return null;
  }
  return snapshot.promotionCodeId ? { promotion_code: snapshot.promotionCodeId } : { coupon: snapshot.couponId };
}

function evaluateOffer({ context, offer, now, baseAmountMinor }: {
  context: CheckoutDiscountContext; offer: CheckoutDiscountOffer; now: number; baseAmountMinor: number;
}): CheckoutDiscountPreview {
  const { campaign, rule, resource, coupon } = offer;
  if (offer.state !== "active" || now < campaign.startsAt || now >= campaign.endsAt) {
    return { ok: false, code: "not_active" };
  }
  const grace = rule.checkoutDiscount?.sessionGraceSeconds;
  if (typeof grace !== "number" || !checkoutResourceBindingReady({ campaignId: campaign.campaignId, revision: campaign.revision, rule, resource, coupon, scope: context.scope })) {
    return { ok: false, code: "not_ready" };
  }
  if (!checkoutBuyerEligible({ context, conditions: rule.conditions })) {
    return { ok: false, code: "not_eligible" };
  }
  const terms = coupon.specification.terms;
  if (terms.kind !== "coupon" || (terms.productIds.length && !terms.productIds.includes(context.productId))
    || !isDiscountResourceSnapshotUsable({ snapshot: coupon.providerSnapshot!, now })
    || !isDiscountResourceSnapshotUsable({ snapshot: resource.providerSnapshot!, now })) {
    return { ok: false, code: "not_eligible" };
  }
  const codeTerms = resource.specification.terms;
  if (!promotionCodeEligible({ context, resource, coupon, baseAmountMinor })) {
    return { ok: false, code: "not_eligible" };
  }
  if (terms.discount.kind === "amount" && terms.discount.currency !== context.price.currency) {
    return { ok: false, code: "not_eligible" };
  }
  const expectedDiscountMinor = checkoutDiscountMinor({ baseAmountMinor, discount: terms.discount });
  return { ok: true, snapshot: {
    ...context.scope, campaignId: campaign.campaignId, campaignRevision: campaign.revision, ruleKey: rule.key,
    actorId: context.actorId, campaignClaimLimit: campaign.limits.campaignClaims, userClaimLimit: campaign.limits.userClaims,
    userPeriodClaimLimit: campaign.limits.userPeriodClaims, periodKey: PROMOTION_CHECKOUT_PERIOD_KEY,
    combinesWithReferral: rule.combinesWithReferral,
    resourceId: resource.operationId, couponId: coupon.providerObjectId!, promotionCodeId: codeTerms.kind === "promotion_code" ? resource.providerObjectId : null,
    productRef: context.productRef, productId: context.productId, priceId: context.priceId, interval: context.price.interval ?? null,
    quantity: context.quantity, currency: context.price.currency, baseAmountMinor, expectedDiscountMinor,
    expectedTotalMinor: baseAmountMinor - expectedDiscountMinor, admittedAt: now, createBefore: Math.ceil(now / 1000) * 1000 + grace * 1000,
  } };
}

function checkoutDiscountMinor({ baseAmountMinor, discount }: { baseAmountMinor: number; discount: CouponTerms["discount"] }): number {
  // Stripe rounds the extended line subtotal's discount half up: 500 minor × 12.5% gives 63.
  const amount = discount.kind === "percent"
    ? Number((BigInt(baseAmountMinor) * BigInt(discount.basisPoints) + BASIS_POINTS_SCALE / 2n) / BASIS_POINTS_SCALE)
    : discount.amountMinor;
  return Math.min(baseAmountMinor, amount);
}

function checkoutBuyerEligible({ context, conditions }: { context: CheckoutDiscountContext; conditions: PromotionRule["conditions"] }): boolean {
  return !context.actor?.suspended && (!conditions.verifiedOnly || Boolean(context.actor?.verified))
    && (!conditions.personalOnly || context.actor?.personalWorkspaceId === context.target.workspaceId)
    && !promotionConditionsFailure({ conditions, registeredAt: context.registeredAt, productRef: context.productRef });
}

function promotionCodeEligible({ context, resource, coupon, baseAmountMinor }: {
  context: CheckoutDiscountContext; resource: DiscountResource; coupon: DiscountResource; baseAmountMinor: number;
}): boolean {
  const terms = resource.specification.terms;
  if (terms.kind !== "promotion_code") {
    return true;
  }
  const remote = resource.providerSnapshot!.terms;
  return remote.kind === "promotion_code" && remote.couponId === coupon.providerObjectId && terms.couponResourceId === coupon.operationId
    && (terms.customerId === null || terms.customerId === context.customerId)
    && (!terms.firstTimeTransaction || Boolean(context.customerId))
    && (terms.minimumAmountMinor === null || (terms.minimumAmountCurrency === context.price.currency && baseAmountMinor >= terms.minimumAmountMinor));
}

function checkoutResourceBindingReady({ campaignId, revision, rule, resource, coupon, scope }: {
  campaignId: string; revision: number; rule: PromotionRule; resource: DiscountResource; coupon: DiscountResource; scope: ProviderScope;
}): boolean {
  const grace = rule.checkoutDiscount?.sessionGraceSeconds;
  const code = resource.specification.terms;
  return rule.kind === "checkout_discount" && rule.checkoutDiscount?.resourceOperationId === resource.operationId
    && typeof grace === "number" && Number.isSafeInteger(grace) && grace >= CHECKOUT_SESSION_MIN_SECONDS && grace <= CHECKOUT_SESSION_MAX_SECONDS
    && resource.revisionId === checkoutDiscountRevisionId({ campaignId, revision, ruleKey: rule.key })
    && readyInScope({ scope, resource }) && readyInScope({ scope, resource: coupon }) && coupon.kind === "coupon"
    && (code.kind === "coupon" ? resource.operationId === coupon.operationId : code.couponResourceId === coupon.operationId
      && resource.providerSnapshot!.terms.kind === "promotion_code" && resource.providerSnapshot!.terms.couponId === coupon.providerObjectId);
}

function readyInScope({ scope, resource }: { scope: ProviderScope; resource: DiscountResource }): boolean {
  return resource.status === "ready" && resource.desiredState === "enabled" && Boolean(resource.providerObjectId)
    && resource.accountId === scope.accountId && resource.mode === scope.mode
    && resource.providerSnapshot?.active === true && resource.providerSnapshot.scope.accountId === scope.accountId
    && resource.providerSnapshot.scope.mode === scope.mode && resource.providerSnapshot.objectId === resource.providerObjectId
    && discountResourceMatches({ resource, snapshot: resource.providerSnapshot });
}
