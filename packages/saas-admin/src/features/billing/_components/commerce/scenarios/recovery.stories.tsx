/** @aiPurpose Exercise precise recovery commands with controlled Action outcomes and durable browser request identity. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { adminScene } from "../../../../_components/scenarios/admin-scene.preview.tsx";
import { CommerceRetryForm } from "../retry-form";
import { CheckoutRecoveryBlock, CheckoutRecoveryLocalView } from "../checkout-recovery/block";
import { CheckoutRecoveryInspectionView } from "../checkout-recovery/inspection";
import { CheckoutLinkRecoveryForm } from "../checkout-recovery/form";
import { retryCommerceFulfillmentAction, readCheckoutRecoveryAction, inspectCheckoutRecoveryAction, recoverCheckoutLinkAction } from "../../scenarios/admin-billing.actions.preview.ts";
import { fulfillment, target, localRecovery, inspection } from "../../scenarios/billing.fixture.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminBillingCommerceConsoleMessages, clientAdminBillingCommerceConsolecheckoutRecoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";

const retryStorageKey = `billing:fulfillment-retry:staff-preview:${target.workspaceId}:${fulfillment.id}`;
const meta = {
  title: "Admin/Billing/Original recovery commands",
  component: CommerceRetryForm,
  subcomponents: { CheckoutRecoveryBlock, CheckoutRecoveryLocalView, CheckoutRecoveryInspectionView, CheckoutLinkRecoveryForm },
  args: { workspaceId: target.workspaceId, fulfillmentId: fulfillment.id, actorId: "staff-preview", initialRequestKey: "retry-original-key" },
  decorators: [adminScene],
  beforeEach() {
    const previous = sessionStorage.getItem(retryStorageKey);
    sessionStorage.removeItem(retryStorageKey);
    retryCommerceFulfillmentAction.mockReset();
    readCheckoutRecoveryAction.mockReset().mockResolvedValue({ data: localRecovery });
    inspectCheckoutRecoveryAction.mockReset().mockResolvedValue({ data: inspection });
    recoverCheckoutLinkAction.mockReset().mockRejectedValue(new Error("Preview refuses unverified recovery"));
    return () => {
      if (previous === null) {
        sessionStorage.removeItem(retryStorageKey);
      } else {
        sessionStorage.setItem(retryStorageKey, previous);
      }
    };
  },
  parameters: { docs: { description: { component: "The real safe-action hooks run against typed preview Actions. Local sessionStorage is real and limited to synthetic identities; no provider or financial mutation occurs." } } },
} satisfies Meta<typeof CommerceRetryForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReasonRequired: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    const reason = await canvas.findByRole("textbox", { name: t.reason() });
    await waitFor(() => expect(reason).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: t.retry() }));
    await expect(reason).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(canvas.getByText(t.reasonRequired())).toBeVisible());
    await expect(retryCommerceFulfillmentAction).not.toHaveBeenCalled();
    // Let the native ErrorList finish before portable stories pause opacity for axe.
    const help = canvas.getByText(t.reasonRequired()).closest(".ant-form-item-explain");
    await expect(help).not.toBeNull();
    await waitFor(async () => {
      await expect(canvasElement.querySelector(".ant-form-show-help-appear, .ant-form-show-help-enter, .ant-form-show-help-item-appear, .ant-form-show-help-item-enter")).toBeNull();
      await expect(help?.getAnimations({ subtree: true }).some((animation) => animation.playState === "running")).toBe(false);
    });
  },
};

export const UnknownReplyReplaysOriginalRequest: Story = {
  beforeEach() {
    retryCommerceFulfillmentAction.mockRejectedValueOnce(new Error("Reply lost"))
      .mockResolvedValue({ data: { ...fulfillment, status: "succeeded", grantId: "grant-preview", code: null } });
  },
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    const reason = await canvas.findByRole("textbox", { name: t.reason() });
    await waitFor(() => expect(reason).toBeEnabled());
    await userEvent.type(reason, "Reconcile the original failed delivery");
    await userEvent.click(canvas.getByRole("button", { name: t.retry() }));
    await expect(await canvas.findByText(t.recoveryUnknown())).toBeVisible();
    await expect(reason).toBeDisabled();
    const replay = await canvas.findByRole("button", { name: t.replayRequest() });
    await waitFor(() => expect(replay).toBeEnabled());
    await userEvent.click(replay);
    await expect(await canvas.findByRole("status")).toHaveTextContent(fulfillment.id);
    await expect(retryCommerceFulfillmentAction).toHaveBeenCalledTimes(2);
    const requests = retryCommerceFulfillmentAction.mock.calls;
    await expect(requests[1]).toEqual(requests[0]);
    await expect(requests[0]?.[0]).toMatchObject({ fulfillmentId: fulfillment.id, requestKey: "retry-original-key" });
    await expect(JSON.parse(sessionStorage.getItem(retryStorageKey)!)).toEqual(requests[0]?.[0]);
  },
};

export const IncompleteInspectionCannotAuthorizeLink: Story = {
  render: () => <CheckoutRecoveryBlock initial={localRecovery} staffUserId="staff-preview" lookup={{ target, purchaseId: localRecovery.purchase.id }} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsolecheckoutRecoveryMessages });
    const inspect = await canvas.findByRole("button", { name: t.inspect() });
    inspect.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await canvas.findByRole("region", { name: t.inspectionTitle() })).toBeVisible();
    await expect(canvas.getByText(t.verifiedOnly())).toBeVisible();
    await expect(canvas.queryByRole("button", { name: t.recover() })).not.toBeInTheDocument();
    await expect(recoverCheckoutLinkAction).not.toHaveBeenCalled();
    await expect(inspectCheckoutRecoveryAction).toHaveBeenCalledWith({ target, purchaseId: localRecovery.purchase.id });
  },
};

export const VerifiedSessionStillNeedsExplicitCommand: Story = {
  render: () => <CheckoutLinkRecoveryForm lookup={{ target, purchaseId: localRecovery.purchase.id }} staffUserId="staff-verified-preview" verifiedSessionId="cs_preview" onRecovered={async () => {}} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsolecheckoutRecoveryMessages });
    await expect(await canvas.findByRole("textbox", { name: t.reasonLabel() })).toBeEnabled();
    await expect(recoverCheckoutLinkAction).not.toHaveBeenCalled();
  },
};
