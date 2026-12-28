import "server-only";
import type { BillingInterval } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";
import type { CatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import { legacyProductRef } from "@xsaas/saas-server/modules/billing/catalog/resolve.ts";
import type { resolveSubscriptionPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";

export function resolveLegacyCheckoutProduct({ priceId, interval, registry, resolvePrice }: { priceId: string; interval: BillingInterval; registry: CatalogRegistry; resolvePrice: typeof resolveSubscriptionPriceId }) {
  const resolved = resolvePrice(priceId);
  if (!resolved) {
    return null;
  }
  const id = resolved.kind === "plan" ? resolved.planId : resolved.addonId;
  const ref = legacyProductRef({ id, interval });
  return registry.document.products.find((product) => product.id === ref.id && product.revision === ref.revision) ?? null;
}
