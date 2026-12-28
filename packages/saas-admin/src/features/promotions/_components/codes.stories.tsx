/** @aiPurpose Recover original staff issuance and distinguish batch disablement from individual code state. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { expect, fn, userEvent, within } from "storybook/test";
import { PromotionCodes } from "./promotion-codes";
import { CodeBatchForm, IssuanceProposalComparison } from "./code-batch-form";
import { issuance, receipt } from "./scenarios/promotion.fixture.ts";
import { prepareIssuanceDraft, updateIssuanceDraft, issuanceDraftStorageKey } from "@xsaas/saas-server/modules/administration/promotion/code-issuance-draft.ts";
import { createPromotionCodeBatchAction, listPromotionCodeBatchesAction, listPromotionCodesAction } from "./scenarios/admin-promotions.actions.preview.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";

const staffUserId = "staff-issuance-preview";
const meta = {
  title: "Admin/Promotions/Original code issuance",
  component: PromotionCodes,
  subcomponents: { CodeBatchForm, IssuanceProposalComparison },
  args: { staffUserId },
  decorators: [adminScene],
  beforeEach() {
    const scope = { installation: window.location.origin, staffUserId };
    const key = issuanceDraftStorageKey(scope);
    const previous = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    const draft = prepareIssuanceDraft({ scope, storage: sessionStorage, command: issuance });
    if (draft.kind === "saved") {
      updateIssuanceDraft({ scope, storage: sessionStorage, expected: draft, event: { kind: "dispatch", attemptId: "attempt-preview" } });
    }
    createPromotionCodeBatchAction.mockReset();
    listPromotionCodeBatchesAction.mockReset().mockResolvedValue({ data: { items: [receipt.batch], nextCursor: null } });
    listPromotionCodesAction.mockReset().mockResolvedValue({ data: { items: receipt.codes, nextCursor: null } });
    return () => {
      if (previous === null) {
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, previous);
      }
    };
  },
  parameters: { docs: { description: { component: "A native saved issuance descriptor is prepared under a synthetic staff identity. Opening never submits. Exact original-key reads recover native-shaped receipts, including distinct batch/code disabled markers. Browser storage and safe-action hooks are real; D1/provider writes are substitutes." } } },
} satisfies Meta<typeof PromotionCodes>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReadOriginalWithoutReplacementIssuance: Story = {
  render: () => <CodeBatchForm staffUserId={staffUserId} initialCampaignId={issuance.campaignId} onCreated={fn()} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    const key = await canvas.findByRole("textbox", { name: t.issuanceRequestKey() });
    await expect(key).toHaveValue(issuance.requestKey);
    await expect(canvas.getByRole("textbox", { name: t.ruleKey() })).toBeDisabled();
    await expect(createPromotionCodeBatchAction).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: t.issuanceRead() }));
    await expect(await canvas.findByText(receipt.codes[0].code)).toBeVisible();
    await expect(listPromotionCodeBatchesAction).toHaveBeenCalledWith({ requestKey: issuance.requestKey });
    await expect(listPromotionCodesAction).toHaveBeenCalledWith({ batchId: receipt.batch.batchId, page: { limit: 100 } });
    await expect(createPromotionCodeBatchAction).not.toHaveBeenCalled();
    await expect(canvas.getByRole("button", { name: t.issuanceNew() })).toBeEnabled();
  },
};
export const BatchDisabledCodeStillIndividuallyEnabled: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await userEvent.click(await canvas.findByRole("button", { name: t.searchBatches() }));
    await expect(await canvas.findByText(receipt.batch.batchId)).toBeVisible();
    await expect(canvas.getByRole("button", { name: t.disable() })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: t.viewCodes() }));
    await expect(await canvas.findByText(receipt.codes[0].code)).toBeVisible();
    await expect(canvas.getAllByRole("button", { name: t.disable() })[1]).toBeEnabled();
  },
};
