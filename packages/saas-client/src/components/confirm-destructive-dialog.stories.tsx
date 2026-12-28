/** @aiPurpose Exercise the shared confirmation contract with controlled pending work and no destructive service. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { ConfirmDestructiveDialog } from "./confirm-destructive-dialog";

const confirm = fn<() => Promise<unknown>>();
const meta = {
  title: "Shared components/Destructive confirmation",
  component: ConfirmDestructiveDialog,
  args: {
    trigger: <Button variant="destructive" />,
    triggerLabel: "Revoke connection",
    title: "Revoke this connection?",
    description: "The connected application will lose access. Existing records remain available.",
    confirmLabel: "Revoke access",
    pendingLabel: "Revoking access…",
    onConfirm: confirm,
  },
  parameters: { docs: { description: { component: "Production confirmation with caller-owned copy and a controlled promise. No record is deleted and no Action runs. Pending disables cancel and confirm; the callback owns failure feedback. Escape and the close affordance retain their native Dialog behavior." } } },
  beforeEach() {
    confirm.mockReset().mockResolvedValue(undefined);
  },
} satisfies Meta<typeof ConfirmDestructiveDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Preserve cancellation, initial focus and keyboard return without invoking the callback. @aiUsage Leaves the reopened confirmation mounted for the native scan. */
export const CancelAndReturn: Story = {
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const common = await getMessages({ locale, module: clientCommonMessages });
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: "Revoke connection" });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: "Revoke this connection?" });
    const cancel = within(dialog).getByRole("button", { name: common.cancel() });
    await waitFor(() => expect(cancel).toHaveFocus());
    await expect(dialog).toHaveAccessibleDescription(meta.args.description);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await body.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await body.findByRole("dialog");
  },
};

/** @aiPurpose Keep a real asynchronous pending state mounted without timers or service calls. @aiUsage The cleanup releases the fixture promise after the native accessibility scan. */
export const Pending: Story = {
  beforeEach() {
    const pending = Promise.withResolvers<void>();
    confirm.mockReturnValue(pending.promise);
    return () => pending.resolve();
  },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const common = await getMessages({ locale, module: clientCommonMessages });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Revoke connection" }));
    const dialog = await body.findByRole("dialog", { name: "Revoke this connection?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Revoke access" }));
    await expect(within(dialog).getByRole("button", { name: "Revoking access…" })).toBeDisabled();
    await expect(within(dialog).getByRole("button", { name: common.cancel() })).toBeDisabled();
    await expect(confirm).toHaveBeenCalledTimes(1);
  },
};

/** @aiPurpose Verify completion closes the confirmation and restores the trigger. @aiUsage A resolved Action-style failure result represents caller-reported failure, without an unhandled rejected event handler. */
export const SettledFailureResult: Story = {
  async play({ canvasElement }) {
    const pending = Promise.withResolvers<unknown>();
    confirm.mockReturnValue(pending.promise);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: "Revoke connection" });
    await userEvent.click(trigger);
    const dialog = await body.findByRole("dialog", { name: "Revoke this connection?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Revoke access" }));
    await expect(within(dialog).getByRole("button", { name: "Revoking access…" })).toBeDisabled();
    pending.resolve({ serverError: "Controlled refusal already reported by caller" });
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(confirm).toHaveBeenCalledTimes(1);
  },
};
