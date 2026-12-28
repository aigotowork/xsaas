/** @aiPurpose Canonical immutable Stripe discount rules and exact readiness checks. */
import type { CouponTerms, DiscountResource, DiscountResourceSnapshot, DiscountResourceTerms } from "./contracts";
import { DISCOUNT_RESOURCE_LIMITS } from "./limits";

/** @aiPurpose Validate and canonicalize supported rules. @aiUsage Null returns a domain refusal; alternative-currency rules are deliberately unsupported. */
export function normalizeDiscountResourceTerms(terms: DiscountResourceTerms): DiscountResourceTerms | null {
  if (!terms || !positiveOrNull(terms.maxRedemptions)) {
    return null;
  }
  switch (terms.kind) {
    case "coupon":
      return normalizeCouponTerms({ terms });
    case "promotion_code":
      return normalizePromotionCodeTerms({ terms });
    default:
      return null;
  }
}

function normalizeCouponTerms({ terms }: { terms: CouponTerms }): CouponTerms | null {
  const { discount, duration, productIds } = terms;
  if (!discount || !duration || !Array.isArray(productIds) || productIds.length > DISCOUNT_RESOURCE_LIMITS.products || !productIds.every(identifier)
    || !timestampOrNull(terms.redeemBy)) {
    return null;
  }
  if (discount.kind === "percent" ? !positiveInteger(discount.basisPoints) || discount.basisPoints > 10_000
    : discount.kind !== "amount" || !positiveInteger(discount.amountMinor) || !currency(discount.currency)) {
    return null;
  }
  if (duration.kind !== "once" && duration.kind !== "forever" && (duration.kind !== "repeating" || !positiveInteger(duration.months))) {
    return null;
  }
  return {
    kind: "coupon",
    discount: discount.kind === "percent" ? { kind: "percent", basisPoints: discount.basisPoints }
      : { kind: "amount", amountMinor: discount.amountMinor, currency: discount.currency.toLowerCase() },
    duration: duration.kind === "repeating" ? { kind: "repeating", months: duration.months } : { kind: duration.kind },
    productIds: [...new Set(productIds)].sort(),
    maxRedemptions: terms.maxRedemptions,
    redeemBy: terms.redeemBy,
  };
}

function normalizePromotionCodeTerms({ terms }: { terms: Extract<DiscountResourceTerms, { kind: "promotion_code" }> }): DiscountResourceTerms | null {
  if (!identifier(terms.couponResourceId)
    || typeof terms.code !== "string" || terms.code.length > DISCOUNT_RESOURCE_LIMITS.codeLength || !/^[a-zA-Z0-9-]+$/.test(terms.code)
    || (terms.customerId !== null && !identifier(terms.customerId)) || !timestampOrNull(terms.expiresAt)
    || typeof terms.firstTimeTransaction !== "boolean" || !positiveOrNull(terms.minimumAmountMinor)
    || (terms.minimumAmountMinor === null ? terms.minimumAmountCurrency !== null : !currency(terms.minimumAmountCurrency))) {
    return null;
  }
  return {
    kind: "promotion_code", couponResourceId: terms.couponResourceId, code: terms.code.toUpperCase(),
    customerId: terms.customerId, expiresAt: terms.expiresAt, maxRedemptions: terms.maxRedemptions,
    firstTimeTransaction: terms.firstTimeTransaction, minimumAmountMinor: terms.minimumAmountMinor,
    minimumAmountCurrency: terms.minimumAmountCurrency?.toLowerCase() ?? null,
  };
}

/** @aiPurpose Compare immutable remote rules and ownership. @aiUsage Fresh provider projections, not local readiness flags, authorize new use. */
export function discountResourceMatches({ resource, snapshot }: { resource: DiscountResource; snapshot: DiscountResourceSnapshot }): boolean {
  if (snapshot.scope.provider !== "stripe" || snapshot.scope.accountId !== resource.accountId || snapshot.scope.mode !== resource.mode
    || snapshot.terms.kind !== resource.kind || (resource.providerObjectId !== null && snapshot.objectId !== resource.providerObjectId)) {
    return false;
  }
  if (resource.specification.source === "create" && (snapshot.operationId !== resource.operationId || snapshot.revisionId !== resource.revisionId)) {
    return false;
  }
  const expected = resource.specification.terms;
  if (snapshot.terms.kind === "coupon") {
    return expected.kind === "coupon" && JSON.stringify(normalizeDiscountResourceTerms(snapshot.terms)) === JSON.stringify(expected);
  }
  if (expected.kind !== "promotion_code" || snapshot.terms.couponId !== resource.specification.couponId) {
    return false;
  }
  const actual = normalizeDiscountResourceTerms({ ...snapshot.terms, couponResourceId: expected.couponResourceId });
  return JSON.stringify(actual) === JSON.stringify(expected);
}

/** @aiPurpose Validate Coupon/code limit compatibility without conflating their constraints. @aiUsage Parent limits stay on the Coupon; code limits may only narrow them. */
export function codeFitsCoupon({ code, coupon }: { code: DiscountResourceTerms; coupon: CouponTerms }): boolean {
  return code.kind === "promotion_code"
    && (coupon.redeemBy === null || (code.expiresAt !== null && code.expiresAt <= coupon.redeemBy))
    && (coupon.maxRedemptions === null || (code.maxRedemptions !== null && code.maxRedemptions <= coupon.maxRedemptions));
}

/** @aiPurpose Apply remote availability and local time/cap boundaries together. @aiUsage Expiration prevents new admission and does not revoke an existing Discount. */
export function isDiscountResourceSnapshotUsable({ snapshot, now }: { snapshot: DiscountResourceSnapshot; now: number }): boolean {
  const terms = snapshot.terms;
  const expiresAt = terms.kind === "coupon" ? terms.redeemBy : terms.expiresAt;
  return snapshot.active && (expiresAt === null || now < expiresAt)
    && Number.isSafeInteger(snapshot.timesRedeemed) && snapshot.timesRedeemed >= 0
    && (terms.maxRedemptions === null || snapshot.timesRedeemed < terms.maxRedemptions);
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function positiveOrNull(value: number | null): boolean {
  return value === null || positiveInteger(value);
}

function timestampOrNull(value: number | null): boolean {
  return value === null || (positiveInteger(value) && value % 1000 === 0);
}

function identifier(value: string): boolean {
  return typeof value === "string" && value.length > 0 && value.length <= DISCOUNT_RESOURCE_LIMITS.identifierLength && !/\s/.test(value);
}

function currency(value: string | null): boolean {
  return typeof value === "string" && /^[a-zA-Z]{3}$/.test(value);
}
