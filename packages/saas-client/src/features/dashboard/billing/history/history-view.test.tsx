/** @aiPurpose Keep saved checkout recovery reachable independently of fresh readiness and current sales. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
import { clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages as getLocaleMessages } from "@xsaas/i18n/translator.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { ProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { BillingTarget, DefinitionRef, ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

const mocks = vi.hoisted(() => ({ checkout: vi.fn(), recovery: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ Link: "a" }));
vi.mock("@xsaas/saas-client/features/dashboard/billing/history/checkout-button.tsx", () => ({
  CatalogCheckoutButton: (props: { canStart: boolean }) => {
    mocks.checkout(props);
    return <button type="button" data-fresh-enabled={props.canStart}>checkout-recovery-control</button>;
  },
  CatalogCheckoutRecovery: (props: { target: BillingTarget; offeredProducts: DefinitionRef[] }) => {
    mocks.recovery(props);
    return <div>archived-checkout-recovery</div>;
  },
}));

const { BillingCommerceHistory } = await import("@xsaas/saas-client/features/dashboard/billing/history/history-view.tsx");
const target: BillingTarget = { workspaceId: "personal", resource: { kind: "project", id: "original" } };
const product: ProductDefinition = {
  id: "credits", revision: 2, name: "Credits", kind: "one_time",
  price: { currency: "USD", amountMinor: 1_000 }, packages: [], meters: [], maximumQuantity: 1,
};

const messages = await loadCatalog(DEFAULT_LOCALE);
const blocked: ProductReadiness = { status: "blocked", code: "provider_unavailable" };
const ready: ProductReadiness = { status: "ready", binding: {
  provider: "stripe", accountId: "fixture", mode: "test", productRef: { id: product.id, revision: product.revision },
  productId: "fixture-product", priceId: "fixture-price", verifiedPrice: product.price,
} };

beforeEach(() => { vi.clearAllMocks(); });

function renderCommerce({ offeredProduct = product, readiness = blocked, offers = [{ product: offeredProduct, readiness }] }: {
  offeredProduct?: ProductDefinition; readiness?: ProductReadiness;
  offers?: Parameters<typeof BillingCommerceHistory>[0]["offers"];
} = {}) {
  return renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><BillingCommerceHistory
    target={target} purchases={{ items: [], nextCursor: null }} fulfillments={{ items: [], nextCursor: null }} query={{}} locale={DEFAULT_LOCALE} offers={offers}
  /></AppIntlProvider>);
}

describe("catalog checkout history caller", () => {
  it.each([
    { currency: "JPY", amountMinor: 1234, major: 1234 },
    { currency: "KWD", amountMinor: 1234, major: 1.234 },
    { currency: "ISK", amountMinor: 500, major: 5 },
    { currency: "UGX", amountMinor: 500, major: 5 },
  ])("displays the offered $currency price using its source units", ({ currency, amountMinor, major }) => {
    const offer = { ...product, price: { currency, amountMinor } };
    const html = renderCommerce({ offeredProduct: offer });
    expect(html).toContain(new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency }).format(major));
  });

  it("keeps the current revision control mounted when fresh readiness is blocked", () => {
    const html = renderCommerce();
    expect(html).toContain("checkout-recovery-control");
    expect(mocks.checkout).toHaveBeenCalledWith({ target, productRef: { id: product.id, revision: product.revision }, name: product.name, canStart: false });
    expect(mocks.recovery).toHaveBeenCalledWith({ target, offeredProducts: [{ id: product.id, revision: product.revision }] });
  });

  it("allows fresh checkout only when native readiness is ready", () => {
    renderCommerce({ readiness: ready });
    expect(mocks.checkout).toHaveBeenCalledWith(expect.objectContaining({ canStart: true }));
  });

  it.each(["month", "year"] as const)("offers an on-sale native %s subscription with its cadence through the same checkout control", async (interval) => {
    const subscription: ProductDefinition = { ...product, kind: "subscription", price: { ...product.price, interval } };
    const html = renderCommerce({ offeredProduct: subscription, readiness: ready });
    const messages = await getLocaleMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerMessages });
    expect(mocks.checkout).toHaveBeenCalledWith({ target, productRef: { id: subscription.id, revision: subscription.revision }, name: subscription.name, canStart: true });
    expect(html).toContain(messages.checkoutPriceCadence({ interval }));
    expect(html).not.toContain(messages.checkoutTrial({ days: 7 }));
  });

  it("discloses the configured trial without changing native readiness or request inputs", async () => {
    const subscription: ProductDefinition = { ...product, kind: "subscription", price: { ...product.price, interval: "month" }, trialDays: 7 };
    const html = renderCommerce({ offeredProduct: subscription });
    const messages = await getLocaleMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerMessages });
    expect(html).toContain(messages.checkoutTrial({ days: 7 }));
    expect(mocks.checkout).toHaveBeenCalledWith(expect.objectContaining({ canStart: false }));
  });

  it("retains original-revision recovery even when no products remain on sale", () => {
    const html = renderCommerce({ offers: [] });
    expect(html).toContain("archived-checkout-recovery");
    expect(mocks.recovery).toHaveBeenCalledWith({ target, offeredProducts: [] });
    expect(mocks.checkout).not.toHaveBeenCalled();
  });
});
