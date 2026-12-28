/** @aiPurpose Installed Stripe SDK adapter with exact rule projections and bounded reconciliation. */
import "server-only";
import type Stripe from "stripe";
import type { CouponTerms, DiscountResource, DiscountResourceSnapshot, DiscountResourcesProvider, PromotionCodeRules } from "./contracts";
import { normalizeDiscountResourceTerms } from "./policy";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";


const RECONCILIATION_PAGE_SIZE = 100;
const MAX_RECONCILIATION_PAGES = 10;
const PROVIDER_TIMEOUT_MS = 30_000;
const COUPON_EXPANSIONS = ["applies_to", "currency_options"];

/** @aiPurpose Bind the existing Stripe client to its authenticated account and mode. @aiUsage This performs account/balance reads only; no caller-supplied account label is trusted. */
export async function createStripeDiscountResourcesProvider({ stripe }: { stripe: Stripe }): Promise<DiscountResourcesProvider> {
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  const scope: ProviderScope = { provider: "stripe", accountId: account.id, mode: balance.livemode ? "live" : "test" };
  async function retrieveCoupon(objectId: string): Promise<DiscountResourceSnapshot> {
    const coupon = await stripe.coupons.retrieve(objectId, { expand: COUPON_EXPANSIONS });
    return couponSnapshot({ coupon, scope });
  }
  const provider: DiscountResourcesProvider = {
    scope,
    async retrieve({ kind, objectId }) {
      try {
        if (kind === "coupon") {
          return await retrieveCoupon(objectId);
        }
        return codeSnapshot({ code: await stripe.promotionCodes.retrieve(objectId), scope });
      } catch (error) {
        if (isMissing(error)) {
          return null;
        }
        throw error;
      }
    },
    async find({ resource }) {
      if (resource.kind === "coupon") {
        const coupon = await provider.retrieve({ kind: "coupon", objectId: couponObjectId(resource.operationId) });
        return { items: coupon ? [coupon] : [], complete: true };
      }
      const terms = resource.specification.terms;
      if (terms.kind !== "promotion_code") {
        throw ruleMismatch();
      }
      const items: DiscountResourceSnapshot[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_RECONCILIATION_PAGES; page++) {
        const codes = await stripe.promotionCodes.list({ code: terms.code, limit: RECONCILIATION_PAGE_SIZE, starting_after: cursor });
        for (const code of codes.data) {
          if (code.metadata?.promotion_operation_id === resource.operationId) {
            items.push(codeSnapshot({ code, scope }));
          }
        }
        if (!codes.has_more) {
          return { items, complete: true };
        }
        cursor = codes.data.at(-1)?.id;
        if (!cursor) {
          return { items, complete: false };
        }
      }
      return { items, complete: false };
    },
    async create({ resource }) {
      assertScope({ resource, scope });
      const terms = resource.specification.terms;
      const metadata = { promotion_operation_id: resource.operationId, promotion_revision_id: resource.revisionId };
      const options = { idempotencyKey: resource.providerIdempotencyKey, timeout: PROVIDER_TIMEOUT_MS, maxNetworkRetries: 0 };
      if (terms.kind === "coupon") {
        const coupon = await stripe.coupons.create({
          id: couponObjectId(resource.operationId), metadata,
          ...(terms.discount.kind === "percent" ? { percent_off: terms.discount.basisPoints / 100 }
            : { amount_off: terms.discount.amountMinor, currency: terms.discount.currency }),
          duration: terms.duration.kind,
          duration_in_months: terms.duration.kind === "repeating" ? terms.duration.months : undefined,
          applies_to: terms.productIds.length > 0 ? { products: terms.productIds } : undefined,
          max_redemptions: terms.maxRedemptions ?? undefined, redeem_by: seconds(terms.redeemBy),
        }, options);
        // Keep the original create parameters/key; optional response fields need an expanded read.
        return retrieveCoupon(coupon.id);
      }
      if (resource.specification.couponId === null) {
        throw ruleMismatch();
      }
      const code = await stripe.promotionCodes.create({
        promotion: { type: "coupon", coupon: resource.specification.couponId }, metadata, active: true,
        code: terms.code, customer: terms.customerId ?? undefined, expires_at: seconds(terms.expiresAt),
        max_redemptions: terms.maxRedemptions ?? undefined,
        restrictions: { first_time_transaction: terms.firstTimeTransaction, minimum_amount: terms.minimumAmountMinor ?? undefined,
          minimum_amount_currency: terms.minimumAmountCurrency ?? undefined },
      }, options);
      return codeSnapshot({ code, scope });
    },
    async disable({ resource }) {
      assertScope({ resource, scope });
      if (!resource.providerObjectId) {
        throw ruleMismatch();
      }
      const options = { idempotencyKey: `promotion-resource:${resource.operationId}:disable`, timeout: PROVIDER_TIMEOUT_MS, maxNetworkRetries: 0 };
      if (resource.kind === "coupon") {
        await stripe.coupons.del(resource.providerObjectId, {}, options);
      } else {
        await stripe.promotionCodes.update(resource.providerObjectId, { active: false }, options);
      }
    },
  };
  return provider;
}

function couponSnapshot({ coupon, scope }: { coupon: Stripe.Coupon; scope: ProviderScope }): DiscountResourceSnapshot {
  if (Object.keys(coupon.currency_options ?? {}).length > 0 || (coupon.duration !== "once" && coupon.duration !== "forever" && coupon.duration !== "repeating")) {
    throw ruleMismatch();
  }
  const rules: CouponTerms = {
    kind: "coupon",
    discount: couponDiscount(coupon),
    duration: couponDuration(coupon),
    productIds: coupon.applies_to?.products ?? [], maxRedemptions: coupon.max_redemptions, redeemBy: milliseconds(coupon.redeem_by),
  };
  const terms = normalizeDiscountResourceTerms(rules);
  if (!terms || terms.kind !== "coupon") {
    throw ruleMismatch();
  }
  return { scope: { ...scope, mode: coupon.livemode ? "live" : "test" }, objectId: coupon.id, terms, active: coupon.valid,
    timesRedeemed: coupon.times_redeemed, operationId: coupon.metadata?.promotion_operation_id ?? null, revisionId: coupon.metadata?.promotion_revision_id ?? null };
}

function couponDiscount(coupon: Stripe.Coupon): CouponTerms["discount"] {
  const basisPoints = Math.round((coupon.percent_off ?? 0) * 100);
  if (coupon.percent_off !== null && (coupon.amount_off !== null || Math.abs(coupon.percent_off * 100 - basisPoints) > 1e-7)) {
    throw ruleMismatch();
  }
  return coupon.percent_off !== null ? { kind: "percent", basisPoints }
    : { kind: "amount", amountMinor: coupon.amount_off ?? 0, currency: coupon.currency ?? "" };
}

function couponDuration(coupon: Stripe.Coupon): CouponTerms["duration"] {
  return coupon.duration === "repeating" ? { kind: "repeating", months: coupon.duration_in_months ?? 0 }
    : coupon.duration === "forever" ? { kind: "forever" } : { kind: "once" };
}

function codeSnapshot({ code, scope }: { code: Stripe.PromotionCode; scope: ProviderScope }): DiscountResourceSnapshot {
  const couponId = typeof code.promotion.coupon === "string" ? code.promotion.coupon : code.promotion.coupon?.id;
  if (!couponId || code.promotion.type !== "coupon" || code.customer_account !== null || Object.keys(code.restrictions.currency_options ?? {}).length > 0) {
    throw ruleMismatch();
  }
  const rules: PromotionCodeRules = {
    code: code.code, customerId: typeof code.customer === "string" ? code.customer : code.customer?.id ?? null,
    expiresAt: milliseconds(code.expires_at), maxRedemptions: code.max_redemptions,
    firstTimeTransaction: code.restrictions.first_time_transaction,
    minimumAmountMinor: code.restrictions.minimum_amount, minimumAmountCurrency: code.restrictions.minimum_amount_currency,
  };
  const normalized = normalizeDiscountResourceTerms({ ...rules, kind: "promotion_code", couponResourceId: couponId });
  if (!normalized || normalized.kind !== "promotion_code") {
    throw ruleMismatch();
  }
  const terms: PromotionCodeRules & { kind: "promotion_code"; couponId: string } = {
    kind: "promotion_code",
    code: normalized.code,
    customerId: normalized.customerId,
    expiresAt: normalized.expiresAt,
    maxRedemptions: normalized.maxRedemptions,
    firstTimeTransaction: normalized.firstTimeTransaction,
    minimumAmountMinor: normalized.minimumAmountMinor,
    minimumAmountCurrency: normalized.minimumAmountCurrency,
    couponId,
  };
  return { scope: { ...scope, mode: code.livemode ? "live" : "test" }, objectId: code.id, terms, active: code.active,
    timesRedeemed: code.times_redeemed, operationId: code.metadata?.promotion_operation_id ?? null, revisionId: code.metadata?.promotion_revision_id ?? null };
}

function couponObjectId(operationId: string): string {
  return `promotion_${operationId}`;
}

function seconds(value: number | null): number | undefined {
  return value === null ? undefined : value / 1000;
}

function milliseconds(value: number | null): number | null {
  return value === null ? null : value * 1000;
}

function isMissing(error: unknown): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === "resource_missing";
}

function ruleMismatch(): Error {
  return Object.assign(new Error("promotion_resource_rules_mismatch"), { code: "rules_mismatch" });
}

function assertScope({ resource, scope }: { resource: DiscountResource; scope: ProviderScope }): void {
  if (resource.accountId !== scope.accountId || resource.mode !== scope.mode) {
    throw ruleMismatch();
  }
}
