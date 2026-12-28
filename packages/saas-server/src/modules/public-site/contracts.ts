import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CatalogRegistry, ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { CatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/index.ts";

export interface PricingSelection {
  product: ProductDefinition;
  category: "free" | "subscription" | "addon" | "one_time";
  summary: string | null;
  description: string | null;
}

export interface PublicPricingProduct extends PricingSelection {
  benefits: PublicPricingBenefit[];
  purchasable: boolean;
}

export interface PublicPricingBenefit {
  id: string;
  label: string;
  value: string;
  detail?: string;
}

export interface PublicPricingDependencies {
  registry: CatalogRegistry;
  content: CatalogContentRegistry;
  readConfig(): Promise<{ isBillingEnabled: boolean; isBillingCheckoutEnabled: boolean }>;
  readReadiness(input: { productRef: ProductDefinition }): Promise<{ status: string }>;
}
export interface PublicPricingReader {
  read(input: { locale: Locale }): Promise<{
    products: PublicPricingProduct[];
    intervals: ("month" | "year")[];
    billingEnabled: boolean;
    checkoutEnabled: boolean;
  }>;
}
