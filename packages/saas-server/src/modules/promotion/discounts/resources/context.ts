/** @aiPurpose Read authenticated resource form choices with fixed Catalog bindings and observed legacy prices. */
import "server-only";
import type Stripe from "stripe";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import type { ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { CatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import { getProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import type { PaymentBinding, ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { CouponTerms, DiscountResourceProductOption, DiscountResourcesContext } from "./contracts";
import type { DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { DISCOUNT_RESOURCE_LIMITS } from "./limits";

const PRICE_READ_BATCH = 5;

/** @aiPurpose Load local Coupon choices and bounded product observations after scope authentication. @aiUsage Runtime supplies the existing provider scope and canonical legacy resolver; this function performs no mutations. */
export async function loadDiscountResourcesContext({ scope, repo, bindings, registry, configuredPriceIds, readPrice, resolveLegacyProduct, couponCursor, couponLimit = DISCOUNT_RESOURCE_LIMITS.defaultPageSize }: ResourcesContextInput): Promise<DiscountResourcesContext> {
  if (!Number.isSafeInteger(couponLimit) || couponLimit < 1 || couponLimit > DISCOUNT_RESOURCE_LIMITS.couponPage
    || (couponCursor !== undefined && (couponCursor.length === 0 || couponCursor.length > DISCOUNT_RESOURCE_LIMITS.identifierLength))) {
    throw new Error("discount_resources_context_invalid_page");
  }
  const products: DiscountResourceProductOption[] = [];
  const warnings: DiscountResourcesContext["warnings"] = [];
  const currentBindings = bindings.filter((binding) => binding.provider === scope.provider && binding.accountId === scope.accountId && binding.mode === scope.mode);
  const uniquePriceIds = [...new Set(configuredPriceIds.filter((priceId) => priceId.trim().length > 0))];
  let productsComplete = currentBindings.length <= DISCOUNT_RESOURCE_LIMITS.contextProducts && uniquePriceIds.length <= DISCOUNT_RESOURCE_LIMITS.contextProducts;
  for (const binding of currentBindings.slice(0, DISCOUNT_RESOURCE_LIMITS.contextProducts)) {
    const result = readBindingProduct({ binding, bindings, scope, registry });
    if (result.warning) {
      warnings.push(result.warning);
      continue;
    }
    products.push(result.option);
  }
  const [coupons, legacy] = await Promise.all([
    repo.list({ scope, status: "ready", desiredState: "enabled", kind: "coupon", page: { limit: couponLimit, cursor: couponCursor } }),
    mapInBatches({ items: uniquePriceIds.slice(0, DISCOUNT_RESOURCE_LIMITS.contextProducts), batchSize: PRICE_READ_BATCH, fn: (priceId) => readLegacyProduct({ priceId, products, scope, readPrice, resolveLegacyProduct }) }),
  ]);
  for (const result of legacy) {
    if (result?.warning) {
      warnings.push(result.warning);
    } else if (result?.option) {
      products.push(result.option);
    }
  }
  const uniqueProducts = [...new Map(products.map((product) => [JSON.stringify([product.productId, product.priceId, product.productRef]), product])).values()];
  productsComplete = productsComplete && uniqueProducts.length <= DISCOUNT_RESOURCE_LIMITS.contextProducts;
  if (!productsComplete) {
    warnings.push({ code: "product_limit" });
  }
  return {
    scope, products: uniqueProducts.slice(0, DISCOUNT_RESOURCE_LIMITS.contextProducts), productsComplete, warnings,
    coupons: { nextCursor: coupons.nextCursor, items: coupons.items.flatMap((coupon) => {
      const terms = coupon.specification.terms;
      if (terms.kind !== "coupon" || !coupon.providerObjectId) {
        return [];
      }
      return [{ operationId: coupon.operationId, providerObjectId: coupon.providerObjectId, revisionId: coupon.revisionId, terms, label: couponLabel(terms) }];
    }) },
  };
}

function readBindingProduct({ binding, bindings, scope, registry }: {
  binding: PaymentBinding;
} & Pick<ResourcesContextInput, "bindings" | "scope" | "registry">) {
  let product: ProductDefinition;
  try {
    product = registry.getProduct(binding.productRef);
  } catch {
    return { warning: { code: "product_unmapped" as const, priceId: binding.priceId } };
  }
  const ready = getProductReadiness({ bindings, scope, product });
  if (ready.status !== "ready") {
    return { warning: { code: "product_mismatch" as const, priceId: binding.priceId } };
  }
  return { option: productOption({ product, productId: binding.productId, priceId: binding.priceId, source: "binding" }) };
}

async function readLegacyProduct({ priceId, products, scope, readPrice, resolveLegacyProduct }: {
  priceId: string; products: DiscountResourceProductOption[];
} & Pick<ResourcesContextInput, "scope" | "readPrice" | "resolveLegacyProduct">) {
  if (products.some((product) => product.priceId === priceId)) {
    return null;
  }
  let price: Stripe.Price;
  try {
    price = await readPrice(priceId);
  } catch {
    return { warning: { code: "product_unavailable" as const, priceId } };
  }
  const interval = supportedBillingInterval(price.recurring?.interval);
  if (interval === null) {
    return { warning: { code: "product_unmapped" as const, priceId } };
  }
  const product = resolveLegacyProduct({ priceId, interval });
  if (!product) {
    return { warning: { code: "product_unmapped" as const, priceId } };
  }
  const productId = typeof price.product === "string" ? price.product : price.product.id;
  if (price.id !== priceId || !price.active || price.livemode !== (scope.mode === "live") || !productId
    || price.recurring?.interval_count !== 1 || price.billing_scheme !== "per_unit" || price.transform_quantity
    || price.unit_amount !== product.price.amountMinor || price.currency !== product.price.currency || interval !== product.price.interval) {
    return { warning: { code: "product_mismatch" as const, priceId } };
  }
  return { option: productOption({ product, productId, priceId, source: "legacy" }) };
}

function productOption({ product, productId, priceId, source }: { product: ProductDefinition; productId: string; priceId: string; source: DiscountResourceProductOption["source"] }): DiscountResourceProductOption {
  return { productId, priceId, productRef: { id: product.id, revision: product.revision }, label: product.name,
    currency: product.price.currency, amountMinor: product.price.amountMinor, interval: product.price.interval ?? null, source };
}

function couponLabel(terms: CouponTerms): string {
  if (terms.discount.kind === "percent") {
    return `${terms.discount.basisPoints / 100}%`;
  }
  return formatPrice({ amount: terms.discount.amountMinor, currency: terms.discount.currency, locale: "en", currencyDisplay: "code", trailingZeroes: true });
}

function supportedBillingInterval(interval: string | null | undefined): "month" | "year" | null {
  if (interval === "month") {
    return "month";
  }
  return interval === "year" ? "year" : null;
}

interface ResourcesContextInput {
  scope: ProviderScope;
  repo: Pick<DiscountResourcesRepo, "list">;
  bindings: readonly PaymentBinding[];
  registry: CatalogRegistry;
  configuredPriceIds: readonly string[];
  readPrice: (priceId: string) => Promise<Stripe.Price>;
  resolveLegacyProduct: (input: { priceId: string; interval: "month" | "year" }) => ProductDefinition | null;
  couponCursor?: string;
  couponLimit?: number;
}
