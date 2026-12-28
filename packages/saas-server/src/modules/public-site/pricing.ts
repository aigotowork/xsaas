import "server-only";

import { publicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { cache } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { CatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/index.ts";
import type { PricingSelection, PublicPricingBenefit, PublicPricingProduct, PublicPricingReader, PublicPricingDependencies } from "./contracts";
import { type CatalogRegistry, type ProductDefinition, definitionKey, combineEntitlements, resolveCreditGrants, resolveProduct } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";

const PRICING_READINESS_BATCH_SIZE = 8;

/** Read anonymous sale projections; provider bindings and account details stay on the server. */
export function createPublicPricingReader({ registry, content, readConfig: getPublicConfig, readReadiness: getReadiness }: PublicPricingDependencies): PublicPricingReader {
  const read = cache(async function getPublicPricing(locale: Locale) {
    const [config, t] = await Promise.all([
      getPublicConfig(),
      getMessages({ locale, module: publicSitePricingMessages }),
    ]);
    const selections = selectPricingProducts({ registry, content, locale });
    const products = await mapInBatches({
      items: selections,
      batchSize: PRICING_READINESS_BATCH_SIZE,
      fn: async (selection): Promise<PublicPricingProduct> => {
        const { product } = selection;
        const effects = resolveProduct({ registry, product }).effects;
        const entitlements = combineEntitlements({ registry, effects });
        const benefits: PublicPricingBenefit[] = entitlements.map((entitlement) => {
          const ref = entitlement.definitions[0];
          const definition = registry.getEntitlement(ref);
          const explanation = content.get({ collection: "entitlements", ...ref, locale });
          const matchingEffects = effects.filter(({ effect }) =>
            effect.kind !== "credit_grant" && effect.entitlement.id === entitlement.id,
          );
          const additive = matchingEffects.every(({ effect }) =>
            (effect.kind === "capacity" || effect.kind === "period_quota") && effect.mode === "add",
          );
          return {
            id: entitlement.id,
            label: explanation?.summary ?? definition.name,
            value: entitlement.kind === "feature"
              ? t.included()
              : entitlement.kind === "period_quota"
                ? t.format(additive ? "additionalQuota" : "quota", { amount: entitlement.amount, interval: entitlement.period.interval })
                : t.format(additive ? "additional" : "capacity", { amount: entitlement.amount }),
          };
        });
        for (const grant of resolveCreditGrants({ registry, effects })) {
          const wallet = registry.getWallet(grant.wallet);
          const explanation = content.get({ collection: "wallets", ...grant.wallet, locale });
          benefits.push({
            id: `${definitionKey(grant.package)}/${grant.effectId}`,
            label: explanation?.summary ?? wallet.name,
            value: t.credits({
              amount: grant.amount,
              interval: grant.schedule.kind === "payment_once" ? "once" : grant.schedule.interval,
            }),
            detail: t.creditExpiry({
              expiry: grant.expiry.kind,
              days: grant.expiry.kind === "after_days" ? grant.expiry.days : 0,
            }),
          });
        }
        const purchasable = product.price.amountMinor > 0
          && config.isBillingEnabled
          && config.isBillingCheckoutEnabled
          && (await getReadiness({ productRef: product })).status === "ready";
        return { ...selection, benefits, purchasable };
      },
    });
    const intervals = (["month", "year"] as const).filter((interval) =>
      products.some(({ product }) => product.kind === "subscription" && product.price.interval === interval),
    );
    return {
      products,
      intervals,
      billingEnabled: config.isBillingEnabled,
      checkoutEnabled: config.isBillingCheckoutEnabled,
    };
  });

  return { read: ({ locale }) => read(locale) };
}

/** Only explicit sales are public offers; add-on sale identities retain their catalog meaning. */
function selectPricingProducts({ registry, content, locale }: {
  registry: CatalogRegistry;
  content: CatalogContentRegistry;
  locale: Locale;
}): PricingSelection[] {
  const offered = new Map<string, { product: ProductDefinition; addon: boolean }>();
  for (const sale of registry.document.sales) {
    const key = definitionKey(sale.product);
    const previous = offered.get(key);
    offered.set(key, {
      product: registry.getProduct(sale.product),
      addon: Boolean(previous?.addon) || sale.id.startsWith("addon."),
    });
  }
  return Array.from(offered.values(), ({ product, addon }): PricingSelection => {
    const explanation = content.get({ collection: "products", id: product.id, revision: product.revision, locale });
    return {
      product,
      category: product.kind === "one_time"
        ? "one_time"
        : addon
          ? "addon"
          : product.price.amountMinor === 0 ? "free" : "subscription",
      summary: explanation?.summary ?? null,
      description: explanation?.description ?? null,
    };
  });
}
