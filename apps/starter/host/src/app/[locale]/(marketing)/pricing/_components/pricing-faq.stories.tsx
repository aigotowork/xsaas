/** @aiPurpose Verify keyboard access and retained billing answers in the real pricing FAQ. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Suspense } from "react";
import { expect, userEvent, within } from "storybook/test";
import { DEFAULT_LOCALE, ENABLED_LOCALES, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { publicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PricingFaq } from "./pricing-faq";

const meta = {
  title: "Marketing/Pricing/FAQ",
  component: PricingFaq,
  args: { locale: DEFAULT_LOCALE },
  render: (args, { globals }) => <Suspense><PricingFaq {...args} locale={isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE} /></Suspense>,
} satisfies Meta<typeof PricingFaq>;

export default meta;
type Story = StoryObj<typeof meta>;

export const KeyboardReadAndSwitch: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: publicSitePricingMessages });
    const first = await canvas.findByRole("button", { name: t.faq.billing.question() });
    const second = canvas.getByRole("button", { name: t.faq.workspace.question() });
    await expect(first).toHaveAttribute("aria-expanded", "false");
    first.focus();
    await userEvent.keyboard("{Enter}");
    await expect(first).toHaveFocus();
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText(t.faq.billing.answer())).toBeVisible();
    await userEvent.click(second);
    await expect(first).toHaveAttribute("aria-expanded", "false");
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText(t.faq.workspace.answer())).toBeVisible();
  },
};

export const DarkExpanded: Story = { ...KeyboardReadAndSwitch, globals: { theme: "dark" } };

export const LocalizedExpanded: Story = { ...KeyboardReadAndSwitch, globals: { locale: ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE } };
