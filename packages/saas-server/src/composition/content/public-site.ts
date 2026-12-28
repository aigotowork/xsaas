/** @aiPurpose Select anonymous billing catalog/config capabilities for public pricing. */
import "server-only";
import { cache } from "react";
import { getPublicConfig } from "@xsaas/app/config/flags.ts";
import { requireApplicationBilling } from "../billing/application";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { createPublicPricingReader, type PublicPricingReader } from "@xsaas/saas-server/modules/public-site/index.ts";

export const createApplicationPublicPricingReader = cache(function createApplicationPublicPricingReader(): PublicPricingReader {
  let runtime: CommerceRuntime | undefined;
  const billing = requireApplicationBilling();
  return createPublicPricingReader({
    registry: billing.getCatalogRegistry(), content: billing.getCatalogContentRegistry(), readConfig: getPublicConfig,
    readReadiness: async (input) => {
      const [{ getReadiness }, { createApplicationBillingRuntime }] = await Promise.all([
        import("@xsaas/saas-server/modules/billing/commerce/index.ts"), import("../billing/index"),
      ]);
      runtime ??= createApplicationBillingRuntime();
      return getReadiness({ ...input, runtime });
    },
  });
});
