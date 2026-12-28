/** @aiPurpose Keep native catalog analytics while replacing request storage in Storybook. */
import type { createApplicationCommerceAnalytics as NativeComposition } from "@xsaas/saas-server/composition/analytics/commerce.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createCommerceAnalytics } from "@xsaas/saas-server/modules/analytics/producers/commerce/index.ts";

/** @aiPurpose Supply the native pricing read capability without external I/O. @aiUsage Storybook replaces application composition with this selected-app catalog projection. */
export function createApplicationCommerceAnalytics(): Pick<ReturnType<typeof NativeComposition>, "commerce"> {
  const catalog = getCatalogRegistry();
  return {
    commerce: createCommerceAnalytics({
      catalog,
      policy: {
        locales: ENABLED_LOCALES,
        currencyMinorUnits: { USD: 2 },
        pages: [],
        items: catalog.document.products.map((product) => ({ item_id: `${product.id}-r${product.revision}`, item_name: product.name, item_category: product.kind })),
      },
      contexts: { bindSource: async () => {}, readSource: async () => null },
      events: { record: async () => ({ status: "preview" }) },
    }),
  };
}
