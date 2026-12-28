/** @aiPurpose Exercise draft preview invalidation, local workspace continuity and original reward recovery without real staff writes. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { PromotionWorkspace } from "./workspace";
import { CampaignTable } from "./campaign-table";
import { CampaignEditor } from "./campaign-editor";
import { ReferralPaymentFields } from "./referral-payment-fields";
import { PromotionField } from "./fields";
import { RewardRecovery } from "./reward-recovery";
import { campaign, reward } from "./scenarios/promotion.fixture.ts";
import { previewPromotionDraftAction, updatePromotionDraftAction, listPromotionRewardsAction, retryPromotionRewardAction } from "./scenarios/admin-promotions.actions.preview.ts";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

const meta = {
  title: "Admin/Promotions/Campaigns and rewards",
  component: PromotionWorkspace,
  subcomponents: { CampaignTable, CampaignEditor, ReferralPaymentFields, PromotionField, RewardRecovery },
  args: { campaigns: { items: [campaign], nextCursor: null }, staffUserId: "staff-promotion-preview" },
  decorators: [adminScene],
  beforeEach() {
    previewPromotionDraftAction.mockReset().mockImplementation(async ({ terms }) => ({ data: { ok: true, value: { terms } } }));
    updatePromotionDraftAction.mockReset().mockImplementation(async ({ terms }) => ({ data: { ok: true, value: { ...campaign, draft: terms, draftVersion: campaign.draftVersion + 1 } } }));
    listPromotionRewardsAction.mockReset().mockResolvedValue({ data: { items: [reward], nextCursor: null } });
    retryPromotionRewardAction.mockReset().mockResolvedValue({ data: { ...reward, status: "succeeded", displayState: "credited" } });
  },
  parameters: { docs: { description: { component: "Native campaign/referral fields and live safe-action hooks with synthetic Action results. Draft publication is distinct from activation; retry uses the original reward ID. No claim, billing or provider write runs." } } },
} satisfies Meta<typeof PromotionWorkspace>;
export default meta;
type Story = StoryObj<typeof meta>;

export const UnpublishedCampaignCannotActivate: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await expect(await canvas.findByRole("button", { name: t.activateSchedule() })).toBeDisabled();
    const edit = canvas.getByRole("button", { name: t.edit() });
    // rc-drawer closes on legacy key codes supplied by trusted browser input.
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    const body = within(canvasElement.ownerDocument.body);
    edit.focus();
    await keyboard.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: t.edit() });
    await waitFor(() => expect(dialog).toBeVisible());
    const name = within(dialog).getByRole("textbox", { name: t.name() });
    await expect(name).toHaveValue(campaign.draft.name);
    await userEvent.click(name);
    await expect(name).toHaveFocus();
    await keyboard.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog", { name: t.edit() })).not.toBeInTheDocument());
    await waitFor(() => expect(edit).toHaveFocus());
  },
};
export const ReferralPreviewInvalidatesBeforeSave: Story = {
  render: () => <CampaignEditor campaign={campaign} onSaved={fn()} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await expect(await canvas.findByRole("spinbutton", { name: t.minorDenominator() })).toHaveValue("10");
    await userEvent.click(canvas.getByRole("button", { name: t.preview() }));
    await expect(await canvas.findByText(t.previewValid())).toBeVisible();
    await userEvent.type(canvas.getByRole("textbox", { name: t.name() }), " revised");
    await expect(canvas.queryByText(t.previewValid())).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: t.saveDraft() }));
    await expect(updatePromotionDraftAction).toHaveBeenCalledWith(expect.objectContaining({ campaignId: campaign.campaignId, expectedVersion: campaign.draftVersion }));
  },
};
export const OriginalRewardRetry: Story = {
  render: () => <RewardRecovery />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await userEvent.click(await canvas.findByRole("button", { name: t.search() }));
    await expect(await canvas.findByText(reward.rewardId)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: t.retryOriginal() }));
    const body = within(canvasElement.ownerDocument.body);
    const confirm = await body.findByRole("tooltip");
    await userEvent.click(within(confirm).getAllByRole("button").at(-1)!);
    await expect(retryPromotionRewardAction).toHaveBeenCalledWith({ rewardId: reward.rewardId });
    await expect(await canvas.findByText(t.displayStates.credited())).toBeVisible();
    await expect(await canvas.findByRole("button", { name: t.retryOriginal() })).toBeDisabled();
  },
};
export const WorkspaceRetainsRewardFilters: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await userEvent.click(await canvas.findByRole("tab", { name: t.rewards() }));
    await userEvent.type(canvas.getByRole("textbox", { name: t.targetUserId() }), "beneficiary-preview");
    await userEvent.click(canvas.getByRole("tab", { name: t.campaigns() }));
    await userEvent.click(canvas.getByRole("tab", { name: t.rewards() }));
    await expect(canvas.getByRole("textbox", { name: t.targetUserId() })).toHaveValue("beneficiary-preview");
  },
};
export const SpanishDraft: Story = { ...ReferralPreviewInvalidatesBeforeSave, globals: { locale: "es", theme: "dark" } };
