/** @aiPurpose Exercise native add-on quantity, recurring-price and workspace eligibility behavior without provider writes. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Toaster, toast } from "sonner";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { TEAM_ADDONS, TEAM_ADDON_IDS, getAddonAmount, getAddonMaxQuantity } from "@xsaas/app/config/constants/addons.ts";
import { isWorkspaceAddonAvailable } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { AddonCards } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/addon-cards.tsx";
import { updateAddonQuantityAction } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing-actions.preview.ts";
import { BILLING_PREVIEW_TEAM_ID, billingMessages } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing.fixture.ts";

const addonId = TEAM_ADDON_IDS[0];
const unavailablePersonalAddon = TEAM_ADDON_IDS.find((id) => !isWorkspaceAddonAvailable({ kind: "personal", limits: TEAM_ADDONS[id].limits }));

const meta = {
  title: "Billing/Customer/Add-ons",
  component: AddonCards,
  args: { teamId: BILLING_PREVIEW_TEAM_ID, workspaceKind: "shared", addons: {}, currentInterval: "month", status: "active", cancelAtPeriodEnd: false, canManage: true },
  beforeEach() {
    updateAddonQuantityAction.mockReset().mockResolvedValue({ data: { success: true } });
    return () => {
      toast.dismiss();
    };
  },
  decorators: [(Story) => <><Story /><Toaster /></>],
  parameters: { docs: { description: { component: "Catalog-derived add-on names, caps and prices. A typed generated-Action substitute records exact workspace/quantity commands. Existing subscriptions can edit recurring units independently of new-checkout configuration; personal workspaces retain removal of ineligible existing items. An empty configured catalog renders no editor." } } },
} satisfies Meta<typeof AddonCards>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DraftAndApplyQuantity: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const { billing: t, locale } = await billingMessages(globals.locale);
    if (!addonId) {
      await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
      return;
    }
    const decrease = canvas.getAllByRole("button", { name: t.addonDecrease() })[0];
    const increase = canvas.getAllByRole("button", { name: t.addonIncrease() })[0];
    await expect(decrease).toBeDisabled();
    increase.focus();
    await userEvent.keyboard("{Enter}");
    const addon = TEAM_ADDONS[addonId];
    const price = formatPrice({ amount: getAddonAmount({ addon, interval: "month" }), currency: addon.currency, locale });
    const recurring = t.recurringPrice.markup({ price, interval: "month", period: (chunks) => chunks });
    await expect(canvas.getByText((text, element) => element?.tagName === "P" && text.includes(recurring))).toBeVisible();
    await expect(updateAddonQuantityAction).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: t.addonAdd() }));
    await waitFor(() => expect(updateAddonQuantityAction).toHaveBeenCalledWith({ teamId: BILLING_PREVIEW_TEAM_ID, addonId, quantity: 1 }));
    await expect(await within(canvasElement.ownerDocument.body).findByText(t.addonUpdated())).toBeVisible();
  },
};

export const ConfiguredQuantityCap: Story = {
  args: { addons: addonId ? { [addonId]: getAddonMaxQuantity(TEAM_ADDONS[addonId]) } : {}, currentInterval: "year" },
  async play({ canvasElement, globals }) {
    if (!addonId) {
      return;
    }
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("button", { name: t.addonIncrease() })[0]).toBeDisabled();
    await expect(canvas.queryByRole("button", { name: t.addonUpdate() })).not.toBeInTheDocument();
    await userEvent.click(canvas.getAllByRole("button", { name: t.addonDecrease() })[0]);
    const maximum = getAddonMaxQuantity(TEAM_ADDONS[addonId]);
    const label = maximum === 1 ? t.addonRemove() : t.addonUpdate();
    await expect(canvas.getByRole("button", { name: label })).toBeEnabled();
    await expect(updateAddonQuantityAction).not.toHaveBeenCalled();
  },
};

export const ReadOnly: Story = {
  args: { canManage: false, addons: addonId ? { [addonId]: 1 } : {} },
  async play({ canvasElement }) {
    for (const button of within(canvasElement).queryAllByRole("button")) {
      await expect(button).toBeDisabled();
    }
    await expect(updateAddonQuantityAction).not.toHaveBeenCalled();
  },
};

export const EndingSubscription: Story = {
  ...ReadOnly,
  args: { canManage: true, cancelAtPeriodEnd: true, addons: addonId ? { [addonId]: 1 } : {} },
};

export const NoPaidAccess: Story = {
  args: { status: "past_due" },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (TEAM_ADDON_IDS.length) {
      await expect(canvas.getByText(t.addonsRequirePaidPlan())).toBeVisible();
    }
    for (const button of canvas.queryAllByRole("button")) {
      await expect(button).toBeDisabled();
    }
  },
};

export const PersonalWorkspaceRetainsRemoval: Story = {
  tags: [],
  args: { workspaceKind: "personal", addons: unavailablePersonalAddon ? { [unavailablePersonalAddon]: 1 } : {} },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (!unavailablePersonalAddon) {
      const available = TEAM_ADDON_IDS.filter((id) => isWorkspaceAddonAvailable({ kind: "personal", limits: TEAM_ADDONS[id].limits }));
      if (available.length) {
        await expect(canvas.getByRole("heading", { name: t.addonsTitle() })).toBeVisible();
        for (const id of available) {
          await expect(canvas.getByText(TEAM_ADDONS[id].name, { exact: true })).toBeVisible();
        }
      } else {
        await expect(canvas.queryByRole("heading", { name: t.addonsTitle() })).not.toBeInTheDocument();
        await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
      }
      await expect(canvas.queryByRole("button", { name: t.addonRemove() })).not.toBeInTheDocument();
      await expect(updateAddonQuantityAction).not.toHaveBeenCalled();
      return;
    }
    await userEvent.click(canvas.getByRole("button", { name: t.addonRemove() }));
    await waitFor(() => expect(updateAddonQuantityAction).toHaveBeenCalledWith({ teamId: BILLING_PREVIEW_TEAM_ID, addonId: unavailablePersonalAddon, quantity: 0 }));
  },
};
