/** @aiPurpose Compose resource lifecycle against the existing D1 binding and lazy Stripe client. */
import "server-only";
import { requireApplicationBilling } from "../billing/application";
import { resolveSubscriptionPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import { resolveLegacyCheckoutProduct } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { env } from "cloudflare:workers";
import type Stripe from "stripe";
import { createStripeDiscountResourcesProvider, loadDiscountResourcesContext, type DiscountResourcesService, type DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/index.ts";
import { createD1DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createDiscountResourcesComposition } from "./checkout";

/** @aiPurpose Create the live in-process resource service. @aiUsage Invoke lazily for provider commands; use the D1 store directly for history when Stripe is disabled. */
export async function createApplicationDiscountResourcesService({ database = env.D1_DB, stripe }: { database?: D1Database | D1DatabaseSession; stripe?: Stripe } = {}): Promise<DiscountResourcesService> {
  return createDiscountResourcesComposition({ database, stripe: stripe ?? await requireApplicationBilling().getProvider() });
}

/** @aiPurpose Provide authenticated readonly scope and native form choices. @aiUsage Authorize staff first; append Coupon pages and display warning codes through surface catalogs. */
export async function readApplicationDiscountResourcesContext({ database = env.D1_DB, stripe: injectedStripe, couponCursor, couponLimit }: {
  database?: D1Database | D1DatabaseSession; stripe?: Stripe; couponCursor?: string; couponLimit?: number;
} = {}): Promise<DiscountResourcesContext> {
  const selection = requireApplicationBilling();
  const stripe = injectedStripe ?? await selection.getProvider();
  const provider = await createStripeDiscountResourcesProvider({ stripe });
  const registry = selection.getCatalogRegistry();
  return loadDiscountResourcesContext({
    scope: provider.scope, repo: createD1DiscountResourcesRepo({ database: "withSession" in database ? database.withSession("first-primary") : database }), bindings: selection.getPaymentBindings(), registry,
    configuredPriceIds: selection.getConfiguredPriceIds(), readPrice: (priceId) => stripe.prices.retrieve(priceId),
    resolveLegacyProduct: ({ priceId, interval }) => resolveLegacyCheckoutProduct({ priceId, interval, registry, resolvePrice: resolveSubscriptionPriceId }), couponCursor, couponLimit,
  });
}

/** @aiPurpose Map legacy prices at the application boundary using the configured catalog. */
export function resolveApplicationLegacyCheckoutProduct(input: { priceId: string; interval: import("@xsaas/saas-server/modules/billing/subscriptions/model.ts").BillingInterval }) {
  return resolveLegacyCheckoutProduct({ ...input, registry: requireApplicationBilling().getCatalogRegistry(), resolvePrice: resolveSubscriptionPriceId });
}

