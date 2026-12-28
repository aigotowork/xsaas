/** @aiPurpose Project the configured immutable sale catalog with deterministic readiness and real localized benefits. */
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { getCatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/index.ts";
import { createPublicPricingReader } from "@xsaas/saas-server/modules/public-site/pricing.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

export function readPricingFixture({ locale, checkoutEnabled = true }: { locale: Locale; checkoutEnabled?: boolean }) {
  return createPublicPricingReader({
    registry: getCatalogRegistry(),
    content: getCatalogContentRegistry(),
    readConfig: async () => ({ isBillingEnabled: true, isBillingCheckoutEnabled: checkoutEnabled }),
    readReadiness: async () => ({ status: "ready" }),
  }).read({ locale });
}
