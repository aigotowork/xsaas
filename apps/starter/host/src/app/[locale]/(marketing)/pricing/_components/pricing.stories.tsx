/** @aiPurpose Exercise real configured offers, comparison and cadence selection with deterministic checkout readiness. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Suspense } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, ENABLED_LOCALES, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientPublicSitePricingMessages, publicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { PricingOffers, PricingCard } from "./pricing-offers";
import { PricingPeriods } from "./pricing-periods";
import { readPricingFixture } from "./pricing.fixture.ts";

const meta = {
  title: "Marketing/Pricing/Configured offers",
  component: PricingOffers,
  subcomponents: { PricingPeriods, PricingCard },
  args: { products: [], interval: "month", locale: DEFAULT_LOCALE },
  parameters: { docs: { description: { component: "Native public pricing reader, immutable configured sales and localized benefits. Config/readiness are deterministic local ports; the shared preview replaces application analytics composition. Links are inspected without navigating or creating checkout sessions." } } },
  loaders: [async ({ globals, parameters }) => ({ pricing: await readPricingFixture({
    locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE,
    checkoutEnabled: parameters.checkoutEnabled !== false,
  }) })],
  render: (args, { globals, loaded }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return <PricingPeriods periods={loaded.pricing.intervals.map((interval: "month" | "year") => ({
      value: interval,
      content: <Suspense><PricingOffers {...args} locale={locale} products={loaded.pricing.products} interval={interval} /></Suspense>,
    }))} />;
  },
} satisfies Meta<typeof PricingOffers>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CompareAndSwitchCadence: Story = {
  async play({ canvasElement, globals, loaded }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [t, cadence] = await Promise.all([
      getMessages({ locale, module: publicSitePricingMessages }),
      getMessages({ locale, module: clientPublicSitePricingMessages }),
    ]);
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    if (!pricing.intervals.length) {
      await expect(canvas.queryByRole("tablist")).not.toBeInTheDocument();
      return;
    }
    await canvas.findByRole("heading", { name: t.plans() });
    const monthly = pricing.products.filter(({ product, category }) => product.kind === "subscription" && category !== "addon" && (product.price.interval === pricing.intervals[0] || category === "free"));
    for (const { product } of monthly) {
      await expect(canvas.getByRole("heading", { name: product.name })).toBeVisible();
    }
    await expect(canvas.getByRole("table", { name: t.comparisonTitle() })).toBeVisible();
    if (pricing.intervals.length > 1) {
      const keyboard = "__vitest_browser__" in globalThis
        ? (await import("vitest/browser")).userEvent
        : userEvent;
      const periodNames = { month: cadence.month(), year: cadence.year() };
      const first = canvas.getByRole("tab", { name: periodNames[pricing.intervals[0]] });
      first.focus();
      await keyboard.keyboard("{ArrowRight}");
      const next = canvas.getByRole("tab", { name: periodNames[pricing.intervals[1]] });
      await expect(next).toHaveFocus();
      await expect(first).toHaveAttribute("aria-selected", "true");
      await expect(next).toHaveAttribute("aria-selected", "false");
      await keyboard.keyboard("{Enter}");
      await waitFor(async () => {
        await expect(canvas.getByRole("tab", { name: periodNames[pricing.intervals[1]] })).toBe(next);
        await expect(next).toHaveFocus();
        await expect(next).toHaveAttribute("aria-selected", "true");
        await expect(first).toHaveAttribute("aria-selected", "false");
        const panel = canvas.getByRole("tabpanel");
        await expect(panel).toBeVisible();
        await expect(panel).toHaveAttribute("aria-labelledby", next.id);
        await expect(next).toHaveAttribute("aria-controls", panel.id);
      });
      for (const yearlyPrice of await canvas.findAllByText(t.billedYearly())) {
        await expect(yearlyPrice).toBeVisible();
      }
    } else {
      await expect(canvas.queryByRole("tablist")).not.toBeInTheDocument();
    }
    const paidLinks = canvas.queryAllByRole("link", { name: t.reviewBilling() });
    for (const link of paidLinks) {
      await expect(link).toHaveAttribute("href", localizedPathname({ locale, pathname: "/dashboard/billing" }));
    }
  },
};

export const CheckoutUnavailable: Story = {
  parameters: { checkoutEnabled: false },
  async play({ canvasElement, globals, loaded }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: publicSitePricingMessages });
    const pricing: Awaited<ReturnType<typeof readPricingFixture>> = loaded.pricing;
    const paid = pricing.products.some(({ product }) => product.price.amountMinor > 0);
    if (paid) {
      const links = await canvas.findAllByRole("link", { name: t.contactAction() });
      for (const link of links) {
        await expect(link).toHaveAttribute("href", localizedPathname({ locale, pathname: "/contact" }));
      }
    }
    await expect(canvas.queryByRole("link", { name: t.reviewBilling() })).not.toBeInTheDocument();
  },
};

export const DarkComparison: Story = { ...CompareAndSwitchCadence, globals: { theme: "dark" } };

export const LocalizedComparison: Story = { ...CompareAndSwitchCadence, globals: { locale: ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE } };

export const EmptyCatalog: Story = {
  render: () => <PricingPeriods periods={[]} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("tablist")).not.toBeInTheDocument();
    await expect(canvas.queryByRole("link")).not.toBeInTheDocument();
  },
};
