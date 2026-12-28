/** @aiPurpose Inspect unknown provider operations and verified scope without creating replacement resources. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { StripeResources } from "./stripe-resources";
import { StripeResourceForm } from "./stripe-resource-form";
import { resource, resourceContext, campaign } from "./scenarios/promotion.fixture.ts";
import { listPromotionResourcesAction, recoverPromotionResourceAction, createPromotionResourceAction, readPromotionResourceContextAction } from "./scenarios/admin-promotions.actions.preview.ts";
import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

const meta = {
  title: "Admin/Promotions/Provider operation recovery",
  component: StripeResources,
  subcomponents: { StripeResourceForm },
  decorators: [adminScene],
  beforeEach() {
    listPromotionResourcesAction.mockReset().mockResolvedValue({ data: { items: [resource], nextCursor: null } });
    recoverPromotionResourceAction.mockReset().mockResolvedValue({ data: { ok: false, error: { code: "recovery_incomplete" } } });
    createPromotionResourceAction.mockReset();
    readPromotionResourceContextAction.mockReset().mockResolvedValue({ data: resourceContext });
  },
  parameters: { docs: { description: { component: "Native unknown operation plus incomplete recovery. Results are typed preview Actions. No Stripe operation occurs, and an unknown result does not permit a replacement create command." } } },
} satisfies Meta<typeof StripeResources>;
export default meta;
type Story = StoryObj<typeof meta>;

export const UnknownOperationKeepsOriginalIdentity: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await userEvent.click(await canvas.findByRole("button", { name: t.search() }));
    await expect(await canvas.findByRole("button", { name: resource.operationId })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: t.createPrepared() })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: t.recover() }));
    await expect(recoverPromotionResourceAction).toHaveBeenCalledWith({ operationId: resource.operationId });
    await userEvent.click(canvas.getByRole("button", { name: resource.operationId }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.resourceDetails() });
    const details = within(dialog).getByRole("region", { name: t.resourceDetails() });
    await expect(details).toHaveAttribute("tabindex", "0");
    await expect(within(details).getByText(resource.requestKey)).toBeVisible();
    await expect(within(details).getByText(t.resourceStates.unknown())).toBeVisible();
    await expect(createPromotionResourceAction).not.toHaveBeenCalled();
  },
};
export const VerifiedScopeAndRealProductChoices: Story = {
  render: () => <StripeResourceForm binding={{ campaignId: campaign.campaignId, revision: 1, ruleKey: "discount" }} onStored={fn()} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await expect(await canvas.findByText(resource.accountId)).toBeVisible();
    await expect(canvas.queryByRole("textbox", { name: t.accountId() })).not.toBeInTheDocument();
    const products = canvas.getByRole("combobox", { name: t.eligibleProducts() });
    await userEvent.click(products);
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(async () => {
      const option = body.getByRole("option", { name: resourceContext.products[0].label });
      await expect(option).toBeVisible();
      for (let node: HTMLElement | null = option; node; node = node.parentElement) {
        await expect(getComputedStyle(node).opacity).toBe("1");
      }
    });
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    await keyboard.keyboard("{Escape}");
    await waitFor(async () => {
      await expect(products).toHaveAttribute("aria-expanded", "false");
      await expect(body.queryByRole("listbox")).not.toBeInTheDocument();
    });
    await expect(createPromotionResourceAction).not.toHaveBeenCalled();
  },
};
export const UnavailableScopeRefusesNewWrites: Story = {
  beforeEach() { readPromotionResourceContextAction.mockResolvedValue({ serverError: { code: "INTERNAL_SERVER_ERROR", message: "Verified provider context unavailable" } }); },
  render: () => <StripeResourceForm binding={{ campaignId: campaign.campaignId, revision: 1, ruleKey: "discount" }} onStored={fn()} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientPromotionAdminMessages });
    await expect(await canvas.findByText("Verified provider context unavailable")).toBeVisible();
    await expect(canvas.getByRole("button", { name: t.prepare() })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: t.create() })).toBeDisabled();
  },
};
