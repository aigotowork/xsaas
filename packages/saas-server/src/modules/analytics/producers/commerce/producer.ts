import "server-only";

import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { createAnalyticsEvent } from "../../catalog/events";
import type { AnalyticsEvent, AnalyticsSourceSurface } from "../../contracts";
import type { CommerceAnalytics, CommerceAnalyticsDependencies } from "./contracts";
import type { CommerceRefundSelection } from "./selectors";

export function createCommerceAnalytics({ events, contexts, policy, catalog }: CommerceAnalyticsDependencies): CommerceAnalytics {
  return { policy, getCatalogItem: getCommerceCatalogItem, bindContext: bindCommerceContext, recordCheckout: recordCommerceCheckout,
    recordProjection: recordCommerceProjection, recordRefundSelections: recordCommerceRefundSelections };

  function getCommerceCatalogItem({ productId, revision }: { productId: string; revision: number }) {
    const product = catalog.getProduct({ id: productId, revision });
    const item = policy.items.find((candidate) => candidate.item_id === `${product.id}-r${product.revision}`);
    const currency = product.price.currency.toUpperCase();
    return item && Object.hasOwn(policy.currencyMinorUnits, currency) ? { item, currency } : null;
  }

  async function bindCommerceContext({ purchaseId, contextId }: { purchaseId: string; contextId: string | null }): Promise<void> {
    try {
      await contexts.bindSource({ sourceKey: commerceContextSourceKey(purchaseId), contextId });
    } catch {
      console.error("Commerce analytics context binding failed");
    }
  }

  async function recordCommerceCheckout({ purchase, occurredAt }: {
    purchase: Purchase;
    occurredAt: number;
  }): Promise<void> {
    if (!purchase.checkoutSessionId || !purchase.checkoutUrl) {
      return;
    }
    const catalog = getCommerceCatalogItem({ productId: purchase.productRef.id, revision: purchase.productRef.revision });
    if (!catalog) {
      return;
    }
    const event = createAnalyticsEvent({
      name: "begin_checkout",
      source: "commerce",
      policy,
      params: {
        currency: catalog.currency,
        items: [{
          item_id: catalog.item.item_id,
          item_name: catalog.item.item_name,
          item_category: catalog.item.item_category,
          quantity: purchase.quantity,
        }],
      },
    });
    if (!event) {
      return;
    }
    await recordCommerceEvent({
      event,
      sourceKey: `commerce:begin_checkout:${purchase.id}`,
      occurredAt,
      contextId: await contexts.readSource(commerceContextSourceKey(purchase.id)),
      sourceSurface: "web",
    });
  }

  async function recordCommerceProjection({ event, sourceKey, occurredAt, contextId, sourceSurface }: {
    event: AnalyticsEvent;
    sourceKey: string;
    occurredAt: number;
    contextId: string | null;
    sourceSurface: AnalyticsSourceSurface;
  }): Promise<void> {
    await recordCommerceEvent({ event, sourceKey, occurredAt, contextId, sourceSurface });
  }

  async function recordCommerceRefundSelections({ selections, contextId, sourceSurface }: {
    selections: readonly CommerceRefundSelection[];
    contextId: string | null;
    sourceSurface: AnalyticsSourceSurface;
  }): Promise<void> {
    for (const selection of selections) {
      await recordCommerceEvent({
        event: selection.event,
        sourceKey: selection.sourceKey,
        occurredAt: selection.occurredAt,
        contextId,
        sourceSurface,
      });
    }
  }

  async function recordCommerceEvent({ event, sourceKey, occurredAt, contextId, sourceSurface }: {
    event: AnalyticsEvent;
    sourceKey: string;
    occurredAt: number;
    contextId: string | null;
    sourceSurface: AnalyticsSourceSurface;
  }): Promise<void> {
    try {
      await events.record({
        sourceKey,
        occurredAt,
        event,
        policy,
        sourceSurface,
        contextId,
      });
    } catch {
      console.error("Commerce analytics recording failed");
    }
  }

}

export function commerceContextSourceKey(purchaseId: string): string {
  return `commerce:context:${purchaseId}`;
}

