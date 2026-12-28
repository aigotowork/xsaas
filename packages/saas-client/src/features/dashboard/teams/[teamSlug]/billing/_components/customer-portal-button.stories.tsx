/** @aiPurpose Exercise portal pending and provider-refusal recovery with the real Action hook and no navigation. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Toaster, toast } from "sonner";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CustomerPortalButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/customer-portal-button.tsx";
import { createBillingPortalSessionAction } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing-actions.preview.ts";
import { BILLING_PREVIEW_TEAM_ID, billingMessages } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing.fixture.ts";

const meta = {
  title: "Billing/Customer/Portal",
  component: CustomerPortalButton,
  args: { teamId: BILLING_PREVIEW_TEAM_ID },
  beforeEach() {
    createBillingPortalSessionAction.mockReset();
    return () => {
      toast.dismiss();
    };
  },
  decorators: [(Story) => <><Story /><Toaster /></>],
  parameters: { docs: { description: { component: "Keyboard starts the real next-safe-action hook. The typed Action substitute holds the request, then returns a localized provider refusal so retry is possible. It never returns a portal URL: successful external navigation belongs to the native provider/browser journey." } } },
} satisfies Meta<typeof CustomerPortalButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PendingThenRetry: Story = {
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const error = { serverError: { code: "PAYMENT_PROVIDER_ERROR", message: t.errorBillingPortal() } };
    let settle: (result: Awaited<ReturnType<typeof createBillingPortalSessionAction>>) => void = () => {};
    createBillingPortalSessionAction.mockReturnValueOnce(new Promise((resolve) => { settle = resolve; })).mockResolvedValue(error);
    const button = within(canvasElement).getByRole("button", { name: t.manageBilling() });
    button.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(createBillingPortalSessionAction).toHaveBeenCalledWith({ teamId: BILLING_PREVIEW_TEAM_ID }));
    await expect(button).toBeDisabled();
    settle(error);
    const failure = await within(canvasElement.ownerDocument.body).findByText(t.errorBillingPortal());
    await waitFor(() => expect(failure).toBeVisible());
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(createBillingPortalSessionAction).toHaveBeenCalledTimes(2));
  },
};
