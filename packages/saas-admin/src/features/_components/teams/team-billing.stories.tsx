/** @aiPurpose Review staff cancellation impact, reason validation and recoverable refusal without native provider effects. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminScene } from "../scenarios/admin-scene.preview.tsx";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CancelTeamSubscription } from "./cancel-team-subscription";
import { adminCancelTeamSubscriptionAction } from "./team-billing.actions.preview.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

let finishCancellation: (() => void) | undefined;

const meta = {
  title: "Admin/Billing/Team subscription cancellation",
  component: CancelTeamSubscription,
  args: { teamId: "team-billing-preview", subscriptionStatus: "past_due", memberCount: 4, openInvoices: { count: 2, totalAmount: 12500, currency: "usd" } },
  decorators: [adminScene],
  beforeEach() { adminCancelTeamSubscriptionAction.mockReset().mockResolvedValue({ serverError: { code: "INTERNAL_SERVER_ERROR", message: "Cancellation result unavailable; inspect the original subscription" } }); },
  parameters: { docs: { description: { component: "Actual cancellation dialog using synthetic risk props and a typed Action substitute. Open invoice totals use minor currency units. Cancellation is immediate and distinct from a refund; provider risk loading remains in TeamBillingCard and is not run by this story." } } },
} satisfies Meta<typeof CancelTeamSubscription>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReasonErrorRetainsImpact: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminTeamsMessages });
    await userEvent.click(await canvas.findByRole("button", { name: t.cancelSubscription() }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.cancelSubscriptionTitle() });
    await waitFor(() => expect(within(dialog).getByText(t.cancelHistoryNotice())).toBeVisible());
    await userEvent.click(within(dialog).getByRole("button", { name: t.cancelSubscription() }));
    const reason = within(dialog).getByRole("textbox", { name: t.reason() });
    // Both the modal and its error help animate opacity before the final a11y observation.
    await waitFor(async () => {
      await expect(reason).toHaveAttribute("aria-invalid", "true");
      await expect(reason).toHaveAccessibleDescription();
      const error = dialog.ownerDocument.getElementById(reason.getAttribute("aria-describedby") ?? "");
      await expect(error).toBeVisible();
      for (let node = error; node && dialog.contains(node); node = node.parentElement) {
        await expect(getComputedStyle(node).opacity).toBe("1");
      }
    });
    await expect(adminCancelTeamSubscriptionAction).not.toHaveBeenCalled();
  },
};
export const RefusalKeepsDialogAndReason: Story = {
  async play({ canvasElement, globals, args }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminTeamsMessages });
    const trigger = await canvas.findByRole("button", { name: t.cancelSubscription() });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.cancelSubscriptionTitle() });
    const reason = within(dialog).getByRole("textbox", { name: t.reason() });
    await userEvent.type(reason, "Confirmed billing incident");
    await userEvent.click(within(dialog).getByRole("button", { name: t.cancelSubscription() }));
    await expect(await within(dialog).findByText("Cancellation result unavailable; inspect the original subscription")).toBeVisible();
    await expect(reason).toHaveValue("Confirmed billing incident");
    await expect(adminCancelTeamSubscriptionAction).toHaveBeenCalledWith({ params: { teamId: args.teamId }, body: { reason: "Confirmed billing incident" } });
    await userEvent.click(within(dialog).getByRole("button", { name: t.keepSubscription() }));
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
export const NoOpenInvoicesAndUnknownStatus: Story = { args: { subscriptionStatus: null, openInvoices: { count: 0, totalAmount: 0, currency: null } } };

export const PendingCommandCannotSubmitTwice: Story = {
  beforeEach: deferCancellation,
  async play(context) {
    const { canvas, dialog, t } = await beginPendingCancellation(context);
    await expect(finishCancellation).toBeDefined();
    finishCancellation?.();
    await expect(await canvas.findByText(t.toastCancelSuccess())).toBeVisible();
    await waitFor(() => expect(within(dialog.ownerDocument.body).queryByRole("dialog", { name: t.cancelSubscriptionTitle() })).not.toBeInTheDocument());
    await expect(adminCancelTeamSubscriptionAction).toHaveBeenCalledTimes(1);
  },
};

/** @aiPurpose Observe readable cancellation feedback while the request is pending. @aiUsage Keep the deferred effect unresolved for the native axe gate; registered cleanup releases it. */
export const PendingCancellation: Story = {
  beforeEach: deferCancellation,
  async play(context) {
    const { canvas, dialog, t } = await beginPendingCancellation(context);
    await expect(dialog).toBeVisible();
    await expect(canvas.queryByText(t.toastCancelSuccess())).not.toBeInTheDocument();
  },
};

function deferCancellation() {
  adminCancelTeamSubscriptionAction.mockImplementation(async () => {
    await new Promise<void>((resolve) => { finishCancellation = resolve; });
    return { data: { cancelled: true } };
  });
  return () => { finishCancellation?.(); finishCancellation = undefined; };
}

async function beginPendingCancellation({ canvasElement, globals, args }: Parameters<NonNullable<Story["play"]>>[0]) {
  const canvas = within(canvasElement);
  const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminTeamsMessages });
  await userEvent.click(await canvas.findByRole("button", { name: t.cancelSubscription() }));
  const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.cancelSubscriptionTitle() });
  const reason = within(dialog).getByRole("textbox", { name: t.reason() });
  await userEvent.type(reason, "Confirmed cancellation");
  const submit = within(dialog).getByRole("button", { name: t.cancelSubscription() });
  submit.focus();
  await userEvent.keyboard("{Enter}{Enter}");
  await waitFor(() => expect(adminCancelTeamSubscriptionAction).toHaveBeenCalledTimes(1));
  await expect(adminCancelTeamSubscriptionAction).toHaveBeenCalledWith({ params: { teamId: args.teamId }, body: { reason: "Confirmed cancellation" } });
  await expect(reason).toBeDisabled();
  await expect(reason).toHaveValue("Confirmed cancellation");
  await expect(within(dialog).getByRole("button", { name: t.keepSubscription() })).toBeDisabled();
  await expect(submit).toHaveTextContent(t.cancelling());
  await waitFor(async () => {
    for (let node: HTMLElement | null = submit; node && dialog.contains(node); node = node.parentElement) {
      await expect(getComputedStyle(node).opacity).toBe("1");
    }
  });
  return { canvas, dialog, t };
}
