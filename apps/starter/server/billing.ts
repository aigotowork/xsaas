/** @aiPurpose Own Starter's Billing registrations and concrete commerce resources. */
import "server-only";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { isBillingEnabled, isBillingCheckoutEnabled } from "@xsaas/app/config/flags.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { paymentBindings } from "@xsaas/app/catalog-bindings/index.ts";
import type { InstalledApplicationBilling, BillingInvocation } from "@xsaas/saas-server/composition/billing/contracts.ts";
import { createBillingAdapters, type CommerceRuntime } from "@xsaas/saas-server/modules/billing/index.ts";
import { createBillingCommerceRepo, createBillingSubscriptionRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createBillingSubscriptions } from "@xsaas/saas-server/modules/billing/subscriptions/service.ts";
import { getStripe } from "@xsaas/saas-server/modules/billing/stripe.ts";
import { createD1CheckoutOfferRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { resolveCheckoutDiscountActor, resolveLegacyCheckoutProduct } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { resolveSubscriptionPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import { createCheckoutDiscountComposition, createDiscountResourcesComposition } from "@xsaas/saas-server/composition/promotion/checkout.ts";
import { createCommerceAnalyticsComposition } from "@xsaas/saas-server/composition/analytics/commerce-service.ts";
import { getCatalogRegistry } from "./catalog";
import { getCatalogContentRegistry } from "./catalog-content";

export const applicationBilling: InstalledApplicationBilling = {
  installed: true,
  isEnabled: isBillingEnabled,
  isCheckoutEnabled: isBillingCheckoutEnabled,
  getPortalConfigurationId: () => getServerConfig().billing.portalConfigId,
  returnUrl: `${SITE_URL}/dashboard/billing/history`,
  createAdapters: () => createBillingAdapters({ resources: [], capacities: [], meters: [] }),
  createRuntime,
  createSubscriptions,
  getCatalogRegistry,
  getCatalogContentRegistry,
  getPaymentBindings: () => paymentBindings,
  getConfiguredPriceIds: () => Object.values(getServerConfig().billing.prices),
  getProvider: getStripe,
  getProviderConfiguration: () => getServerConfig().billing,
  createCommerceProjection: () => createCommerceAnalyticsComposition({ billing: applicationBilling }).projection,
};

function createRuntime({ db, now }: BillingInvocation): CommerceRuntime {
  const analytics = createCommerceAnalyticsComposition({ billing: applicationBilling }).commerce;
  const subscriptions = createSubscriptions({ db, now });
  const offers = createD1CheckoutOfferRepo({ db });
  return {
    repo: createBillingCommerceRepo({ db }), registry: getCatalogRegistry(), bindings: paymentBindings, now,
    resolveLegacyProduct: (input) => resolveLegacyCheckoutProduct({ ...input, registry: getCatalogRegistry(), resolvePrice: resolveSubscriptionPriceId }),
    checkout: {
      discounts: createCheckoutDiscountComposition({
        db, now: () => now, admissionsEnabled: () => getServerConfig().switches.promotionAdmissions,
        resources: async () => createDiscountResourcesComposition({ database: db.$client, stripe: await getStripe() }),
      }),
      resolveActor: (input) => resolveCheckoutDiscountActor({ ...input, repo: offers }),
      createProvider: async () => {
        const { createStripeCheckoutProvider } = await import("@xsaas/saas-server/modules/billing/commerce/stripe.ts");
        return createStripeCheckoutProvider({ stripe: await getStripe(), config: getServerConfig().billing });
      },
      ensureCustomer: ({ workspaceId }) => subscriptions.ensureStripeCustomer({ teamId: workspaceId }),
      availability: async () => (await getRuntimeFeatures()).billingCheckout,
      configuredScope: getServerConfig().billing,
      injectedProvider: false,
      bindAnalytics: analytics.bindContext,
      recordAnalytics: analytics.recordCheckout,
    },
    recovery: {
      createProvider: async () => {
        const { createStripeCheckoutRecoveryProvider } = await import("@xsaas/saas-server/modules/billing/commerce/recovery/provider.ts");
        return createStripeCheckoutRecoveryProvider({ stripe: await getStripe(), config: getServerConfig().billing });
      },
    },
  };
}

function createSubscriptions({ db, now }: BillingInvocation) {
  return createBillingSubscriptions({ repo: createBillingSubscriptionRepo({ db }), getProvider: getStripe, now: () => new Date(now) });
}
