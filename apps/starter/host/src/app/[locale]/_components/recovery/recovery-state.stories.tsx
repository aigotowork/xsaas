/** @aiPurpose Document localized missing-page exits and a real error-boundary retry callback. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientPublicSiteDiscoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { FrameworkNavigationProvider } from "@xsaas/saas-vinext/components/framework-navigation-provider.tsx";
import { RecoveryState } from "./recovery-state";

const meta = {
  title: "Workspace/Recovery/Page recovery",
  component: RecoveryState,
  args: { kind: "not-found" },
  decorators: [(Story) => <FrameworkNavigationProvider><Story /></FrameworkNavigationProvider>],
  parameters: { docs: { description: { component: "Real localized error/404 surface. Retry invokes a callback spy and Storybook's framework refresh mock; full document reload, HTTP status and actual navigation are application boundaries." } } },
} satisfies Meta<typeof RecoveryState>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Provide understandable localized exits when a page is missing. @aiUsage Checks links without navigating out of the story. */
export const MissingPage: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPublicSiteDiscoveryMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(t.notFoundTitle());
    await expect(canvas.getByRole("link", { name: t.home() })).toHaveAttribute("href");
    await expect(canvas.getByRole("link", { name: t.feedback() })).toHaveAttribute("href");
    await expect(canvas.queryByRole("button", { name: t.retry() })).not.toBeInTheDocument();
  },
};

/** @aiPurpose Retry an unexpected failure through the supplied boundary callback. @aiUsage The visible error surface remains mounted after the callback spy. */
export const RetryError: Story = {
  args: { kind: "error", onRetry: fn() },
  async play({ canvasElement, globals, args }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPublicSiteDiscoveryMessages });
    const canvas = within(canvasElement);
    const retry = canvas.getByRole("button", { name: t.retry() });
    retry.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(t.errorTitle());
  },
};

/** @aiPurpose Preserve recovery actions with translated copy and shared dark tokens. @aiUsage Exercises the same callback path in Chinese. */
export const ChineseDarkError: Story = { ...RetryError, globals: { locale: "zh", theme: "dark" } };
