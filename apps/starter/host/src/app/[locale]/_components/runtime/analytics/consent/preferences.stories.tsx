/** @aiPurpose Exercise the real analytics preference controls without mounting a collector or sending analytics. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAnalyticsConsentMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getAnalyticsConsentSnapshot, grantAnalyticsConsent } from "@xsaas/saas-server/modules/analytics/consent/index.ts";
import { AnalyticsPreferences } from "./preferences";
import { resetConsent } from "./consent.preview.ts";

const meta = {
  title: "Runtime/Analytics/Preferences",
  component: AnalyticsPreferences,
  args: { config: { enabled: true, state: "configured-to-attempt", measurementId: null } },
  beforeEach: resetConsent,
  parameters: { docs: { description: { component: "The production consent popover and browser preference store. No collector, Google tag, identity or server Action is mounted. The host supplies locale/theme; each story restores the prior local consent record." } } },
} satisfies Meta<typeof AnalyticsPreferences>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify explicit choices and synchronous withdrawal. @aiUsage Keeps the final withdrawn state open for the native accessibility scan. */
export const GrantAndWithdraw: Story = {
  async play({ canvasElement, globals, step }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAnalyticsConsentMessages });
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: msg.preferences() });
    await step("Opening preferences does not grant consent", async () => {
      await userEvent.tab();
      await expect(trigger).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await expect(await body.findByRole("status")).toHaveTextContent(msg.status.unknown());
      await expect(getAnalyticsConsentSnapshot().status).toBe("unknown");
    });
    await step("Explicit allow offers withdrawal and persists the choice", async () => {
      await userEvent.click(body.getByRole("button", { name: msg.allow() }));
      await waitFor(() => expect(body.getByRole("status")).toHaveTextContent(msg.status.granted()));
      await expect(getAnalyticsConsentSnapshot().status).toBe("granted");
      await expect(body.getByRole("button", { name: msg.withdraw() })).toBeVisible();
    });
    await step("Withdrawal is immediate and permits a later explicit decision", async () => {
      await userEvent.click(body.getByRole("button", { name: msg.withdraw() }));
      await waitFor(() => expect(body.getByRole("status")).toHaveTextContent(msg.status.denied()));
      await expect(getAnalyticsConsentSnapshot().status).toBe("denied");
      await expect(body.getByRole("button", { name: msg.allow() })).toBeVisible();
      await expect(body.getByRole("button", { name: msg.reject() })).toBeVisible();
      const popover = body.getByRole("dialog", { name: msg.title() });
      const box = popover.getBoundingClientRect();
      await expect(box.left).toBeGreaterThanOrEqual(0);
      await expect(box.right).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
    });
  },
};

/** @aiPurpose Keep explicit rejection available without collecting data. @aiUsage Leaves the denied state open for the accessibility scan. */
export const Decline: Story = {
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAnalyticsConsentMessages });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: msg.preferences() }));
    await userEvent.click(await body.findByRole("button", { name: msg.reject() }));
    await waitFor(() => expect(body.getByRole("status")).toHaveTextContent(msg.status.denied()));
    await expect(getAnalyticsConsentSnapshot().status).toBe("denied");
  },
};

/** @aiPurpose Preserve recovery from a previous grant after deployment disables collection. @aiUsage Does not mount any collector or transport. */
export const DisabledWithPriorGrant: Story = {
  args: { config: { enabled: false, state: "off", measurementId: null } },
  beforeEach() {
    const restore = resetConsent();
    grantAnalyticsConsent();
    return restore;
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientAnalyticsConsentMessages });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: msg.preferences() }));
    const dialog = within(await body.findByRole("dialog", { name: msg.title() }));
    await waitFor(() => expect(dialog.getByText(msg.unavailable())).toBeVisible());
    await expect(dialog.getByRole("button", { name: msg.withdraw() })).toBeEnabled();
    await expect(getAnalyticsConsentSnapshot().status).toBe("granted");
  },
};

/** @aiPurpose Check preferences using the shared dark tokens. @aiUsage Reuses the full grant/withdraw keyboard and state scenario. */
export const DarkPreferences: Story = { ...GrantAndWithdraw, globals: { theme: "dark" } };
