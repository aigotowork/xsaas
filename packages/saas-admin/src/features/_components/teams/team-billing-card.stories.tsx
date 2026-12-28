/** @aiPurpose Exercise the browser billing card's risk composition and absence without a subscription. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { adminScene } from "../scenarios/admin-scene.preview.tsx";
import { TeamBillingCard } from "./team-billing-card";
import { adminCancelTeamSubscriptionAction } from "./team-billing.actions.preview.ts";
import { browserActionClient, billingCardRisk, resetTeamBillingCardPreview } from "./team-billing-card.preview.ts";

const meta = {
  title: "Admin/Billing/Team billing card",
  component: TeamBillingCard,
  decorators: [adminScene],
  args: { teamId: billingCardRisk.teamId },
  beforeEach() {
    resetTeamBillingCardPreview();
    browserActionClient.getAdminTeamBillingRisk.mockResolvedValue(billingCardRisk);
    adminCancelTeamSubscriptionAction.mockReset().mockRejectedValue(new Error("Card scene refuses cancellation"));
    return resetTeamBillingCardPreview;
  },
  parameters: { docs: { description: { component: "Real TeamBillingCard with its typed cookie HTTP risk substitute. The card title, description, invoice/member impact and no-subscription omission run; no Stripe invoice read or cancellation executes." } } },
} satisfies Meta<typeof TeamBillingCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SubscribedCardRetainsRisk: Story = {
  async play({ args, canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: clientAdminTeamsMessages });
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(t.billingTitle())).toBeVisible();
    await expect(canvas.getByText(t.billingDescription())).toBeVisible();
    await expect(browserActionClient.getAdminTeamBillingRisk).toHaveBeenCalledOnce();
    await expect(browserActionClient.getAdminTeamBillingRisk).toHaveBeenCalledWith({ teamId: args.teamId }, { signal: expect.any(AbortSignal) });
    await userEvent.click(canvas.getByRole("button", { name: t.cancelSubscription() }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.cancelSubscriptionTitle() });
    await waitFor(async () => {
      await expect(dialog).toBeVisible();
      await expect(getComputedStyle(dialog).opacity).toBe("1");
    });
    await expect(within(dialog).getByText(t.cancelMembersWarning({ count: billingCardRisk.memberCount }))).toBeVisible();
    const invoices = billingCardRisk.openInvoices;
    if (!invoices.currency) {
      throw new Error("Subscribed-card fixture requires an invoice currency");
    }
    await expect(within(dialog).getByText(t.cancelInvoicesWarning({ count: invoices.count, amount: formatPrice({ amount: invoices.totalAmount, currency: invoices.currency, locale }) }))).toBeVisible();
    await expect(within(dialog).getByText(t.cancelHistoryNotice())).toBeVisible();
    await expect(adminCancelTeamSubscriptionAction).not.toHaveBeenCalled();
  },
};

export const NoSubscriptionOmitsCard: Story = {
  render: (args) => <><TeamBillingCard {...args} /><output>Risk read completed</output></>,
  beforeEach() {
    browserActionClient.getAdminTeamBillingRisk.mockResolvedValue({ ...billingCardRisk, stripeSubscriptionId: null, subscriptionStatus: null, openInvoices: { count: 0, totalAmount: 0, currency: null } });
  },
  async play({ args, canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const t = await getMessages({ locale, module: clientAdminTeamsMessages });
    await expect(await within(canvasElement).findByText("Risk read completed")).toBeVisible();
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(t.billingTitle())).not.toBeInTheDocument();
    await expect(canvas.queryByText(t.billingDescription())).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: t.cancelSubscription() })).not.toBeInTheDocument();
    await expect(browserActionClient.getAdminTeamBillingRisk).toHaveBeenCalledOnce();
    await expect(browserActionClient.getAdminTeamBillingRisk).toHaveBeenCalledWith({ teamId: args.teamId }, { signal: expect.any(AbortSignal) });
    await expect(adminCancelTeamSubscriptionAction).not.toHaveBeenCalled();
  },
};
