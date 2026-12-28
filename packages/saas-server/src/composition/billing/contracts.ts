/** @aiPurpose Native application-selected Billing factories; definitions never retain invocation resources. */
import type Stripe from "stripe";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { BillingAdapters, CommerceRuntime } from "@xsaas/saas-server/modules/billing/index.ts";
import type { CatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { CatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/index.ts";
import type { PaymentBinding, ProviderScopeConfiguration } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { BillingSubscriptions } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";
import type { StripeCommerceProjection } from "@xsaas/saas-server/modules/analytics/producers/commerce/index.ts";
import type { UninstalledApplicationBilling } from "./selection";

export interface BillingInvocation {
  db: ReturnType<typeof getDB>;
  now: number;
}

export interface InstalledApplicationBilling {
  installed: true;
  isEnabled(): boolean;
  isCheckoutEnabled(): Promise<boolean>;
  getPortalConfigurationId(): string | undefined;
  returnUrl: string;
  createAdapters(input: BillingInvocation): BillingAdapters;
  createRuntime(input: BillingInvocation): CommerceRuntime;
  createSubscriptions(input: BillingInvocation): BillingSubscriptions;
  getCatalogRegistry(): CatalogRegistry;
  getCatalogContentRegistry(): CatalogContentRegistry;
  getPaymentBindings(): readonly PaymentBinding[];
  getConfiguredPriceIds(): string[];
  getProvider(): Promise<Stripe>;
  getProviderConfiguration(): ProviderScopeConfiguration;
  createCommerceProjection(): StripeCommerceProjection;
}

export type ApplicationBilling = InstalledApplicationBilling | UninstalledApplicationBilling;
