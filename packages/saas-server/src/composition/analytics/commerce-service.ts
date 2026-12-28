/** @aiPurpose Compose commercial facts with explicitly supplied Billing capabilities and no identity inference. */
import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { InstalledApplicationBilling } from "../billing/contracts";
import { createBillingCommerceRepo, type BillingAnalyticsSourcesRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/index.ts";
import { createCommerceAnalytics, createStripeCommerceProjection, createCommerceAnalyticsRecovery, type CommerceAnalytics, type StripeCommerceProjection, type CommerceAnalyticsRecovery } from "@xsaas/saas-server/modules/analytics/producers/commerce/index.ts";
import { createApplicationAnalyticsService } from "./service";

const CURRENCY_MINOR_UNITS = { USD: 2 } as const;

export function createCommerceAnalyticsComposition({ billing: selection }: {
  billing: Pick<InstalledApplicationBilling, "getCatalogRegistry" | "getProvider" | "getProviderConfiguration">;
}): { commerce: CommerceAnalytics; projection: StripeCommerceProjection; recovery: CommerceAnalyticsRecovery } {
  let sources: BillingAnalyticsSourcesRepo | undefined;
  const analytics = createApplicationAnalyticsService();
  const catalog = selection.getCatalogRegistry();
  const commerce = createCommerceAnalytics({
    events: analytics.events, contexts: analytics.contexts, catalog,
    policy: {
      locales: ENABLED_LOCALES, currencyMinorUnits: CURRENCY_MINOR_UNITS, pages: [],
      items: catalog.document.products.map((product) => ({ item_id: `${product.id}-r${product.revision}`, item_name: product.name, item_category: product.kind })),
    },
  });
  const projection = createStripeCommerceProjection({ commerce, contexts: analytics.contexts });
  const recovery = createCommerceAnalyticsRecovery({
    enabled: () => getServerConfig().analytics.serverEnabled,
    contexts: analytics.contexts, projection,
    provider: selection.getProvider,
    sources: {
      listPaymentFacts({ now, limit, cursor }) {
        return getSources().listPaymentFacts({ scope: selection.getProviderConfiguration(), since: now - ANALYTICS_LIMITS.eventAgeMs, until: now, limit, cursor });
      },
      listCheckouts({ now, limit, cursor }) {
        return getSources().listCheckouts({ scope: selection.getProviderConfiguration(), since: now - ANALYTICS_LIMITS.eventAgeMs, until: now, limit, cursor });
      },
      readOriginals(input) {
        return getSources().readOriginals(input);
      },
    },
    cursors: {
      get: (key) => env.KV_STORE.get(key),
      put: ({ key, value, ttlSeconds }) => env.KV_STORE.put(key, value, { expirationTtl: ttlSeconds }),
      delete: (key) => env.KV_STORE.delete(key),
    },
  });
  return { commerce, projection, recovery };

  function getSources(): BillingAnalyticsSourcesRepo {
    return sources ??= createBillingCommerceRepo({ db: getDB() }).analyticsSources;
  }
}
