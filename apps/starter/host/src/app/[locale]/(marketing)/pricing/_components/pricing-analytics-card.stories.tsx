/** @aiPurpose Exercise the real offer observer across unavailable and locally ready analytics without sending a tag event. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Suspense } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { connectBrowserAnalyticsReporter, notifyBrowserAnalyticsReady, type BrowserItemReport } from "@xsaas/saas-server/modules/analytics/browser/index.ts";
import { PricingAnalyticsCard } from "./pricing-analytics-card";
import { PricingCard } from "./pricing-offers";
import { readPricingFixture } from "./pricing.fixture.ts";

const collector = fn<(report: BrowserItemReport) => boolean>(() => false);

const meta = {
  title: "Marketing/Pricing/Analytics readiness",
  component: PricingAnalyticsCard,
  args: { analytics: null, children: null },
  beforeEach() {
    collector.mockReset().mockReturnValue(false);
    return connectBrowserAnalyticsReporter(collector);
  },
  loaders: [async ({ globals }) => ({ pricing: await readPricingFixture({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE }) })],
  render: (_args, { loaded, globals }) => {
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    const offer = pricing.products.find(({ purchasable }) => purchasable) ?? pricing.products[0];
    return offer ? <Suspense><PricingCard offer={offer} locale={isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE} /></Suspense> : <PricingAnalyticsCard analytics={null}>{null}</PricingAnalyticsCard>;
  },
  parameters: { docs: { description: { component: "Renders the native PricingCard and its actual PricingAnalyticsCard. A scoped reporter records attempted observations locally. It starts unavailable, then accepts a visible offer after readiness; no Google tag, identity or provider is mounted. Trusted pointer selection remains a browser journey boundary." } } },
} satisfies Meta<typeof PricingAnalyticsCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const VisibleOfferRetriesOnlyUntilAccepted: Story = {
  async play({ canvasElement, loaded }) {
    const canvas = within(canvasElement);
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    const offer = pricing.products.find(({ purchasable }) => purchasable);
    if (!offer) {
      await expect(collector).not.toHaveBeenCalled();
      return;
    }
    const heading = await canvas.findByRole("heading", { name: offer.product.name });
    heading.scrollIntoView();
    await waitFor(() => expect(collector).toHaveBeenCalledWith(expect.objectContaining({ name: "view_item_list" })));
    collector.mockClear().mockReturnValue(true);
    notifyBrowserAnalyticsReady();
    await waitFor(() => expect(collector).toHaveBeenCalledTimes(1));
    const report = collector.mock.calls[0][0];
    await expect(report.item.params.items[0].item_id).toBe(`${offer.product.id}-r${offer.product.revision}`);
    notifyBrowserAnalyticsReady();
    await expect(collector).toHaveBeenCalledTimes(1);
  },
};

export const NoPurchasableItem: Story = {
  render: (_args, { loaded, globals }) => {
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    const offer = pricing.products[0];
    return offer ? <Suspense><PricingCard offer={{ ...offer, purchasable: false }} locale={isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE} /></Suspense> : <PricingAnalyticsCard analytics={null}>{null}</PricingAnalyticsCard>;
  },
  async play({ canvasElement, loaded }) {
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    if (pricing.products[0]) {
      await within(canvasElement).findByRole("heading", { name: pricing.products[0].product.name });
    }
    notifyBrowserAnalyticsReady();
    await expect(collector).not.toHaveBeenCalled();
  },
};
