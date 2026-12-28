/** @aiPurpose Exercise native plan policy, scoped checkout identity and cancellation recovery through real client components. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { Toaster, toast } from "sonner";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_PLAN_ID, IS_YEARLY_BILLING_ENABLED, PAID_PLAN_IDS, TEAM_PLANS } from "@xsaas/app/config/constants/plans.ts";
import { TRIAL_SETUP_PENDING_REASON } from "@xsaas/saas-server/modules/billing/payment-return.ts";
import { PlanCards } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/plan-cards.tsx";
import { CompletePaymentCard, PlanCardActionButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/plan-card-actions.tsx";
import * as actions from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing-actions.preview.ts";
import { BILLING_PREVIEW_TEAM_ID, billingMessages, prepareBillingPreview } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing.fixture.ts";

const paidPlanId = PAID_PLAN_IDS[0] ?? DEFAULT_PLAN_ID;
const onUrlUpdate = fn();

const meta = {
  title: "Billing/Customer/Plans",
  component: PlanCards,
  subcomponents: { CompletePaymentCard, PlanCardActionButton },
  args: {
    teamId: BILLING_PREVIEW_TEAM_ID, workspaceKind: "shared", currentPlanId: DEFAULT_PLAN_ID,
    currentInterval: null, status: null, planExpiresAt: null, cancelAtPeriodEnd: false,
    needsPaymentAction: false, canManage: true, isTrialEligible: true,
  },
  async beforeEach({ parameters, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    for (const action of Object.values(actions)) {
      action.mockReset().mockResolvedValue({ serverError: { code: "PREVIEW_UNCONFIGURED", message: t.errorPaymentProvider() } });
    }
    onUrlUpdate.mockClear();
    const restore = prepareBillingPreview({ checkoutEnabled: parameters.checkoutEnabled !== false });
    return () => {
      toast.dismiss();
      restore();
    };
  },
  decorators: [(Story, { parameters }) => <NuqsTestingAdapter hasMemory searchParams={parameters.paymentQuery ?? ""} onUrlUpdate={onUrlUpdate}><Story /><Toaster /></NuqsTestingAdapter>],
  parameters: { docs: { description: { component: "Uses real next-safe-action hooks and native NuqsTestingAdapter. Generated Action calls are typed local substitutes. Public checkout config has no Stripe key, receipts use one deterministic workspace ID and dialogs/polling preserve native server confirmation boundaries." } } },
} satisfies Meta<typeof PlanCards>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ReadOnly: Story = {
  args: { canManage: false },
  async play({ canvasElement, globals }) {
    const { billing: t, promotion } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.currentPlanBadge())).toBeVisible();
    await expect(canvas.queryByRole("textbox", { name: promotion.discountCode() })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
    for (const action of Object.values(actions)) {
      await expect(action).not.toHaveBeenCalled();
    }
  },
};

export const CheckoutDisabled: Story = {
  parameters: { checkoutEnabled: false },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.checkoutDisabledNotice())).toBeVisible();
    await expect(canvas.queryByRole("button", { name: t.subscribe() })).not.toBeInTheDocument();
    await expect(actions.createSubscriptionAction).not.toHaveBeenCalled();
  },
};

export const CheckoutRefusalKeepsReceipt: Story = {
  tags: [],
  async play({ canvasElement, globals }) {
    const { billing: t, promotion } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (!PAID_PLAN_IDS.length) {
      await assertFreeCatalogFallback({ canvasElement, billing: t });
      return;
    }
    actions.createSubscriptionAction.mockResolvedValue({ serverError: { code: "PAYMENT_PROVIDER_ERROR", message: t.errorPaymentProvider() } });
    await userEvent.type(canvas.getByRole("textbox", { name: promotion.discountCode() }), "PREVIEW");
    const subscribe = canvas.getAllByRole("button", { name: t.subscribe() })[0];
    await userEvent.click(subscribe);
    await waitFor(() => expect(actions.createSubscriptionAction).toHaveBeenCalledTimes(1));
    await expect(await within(canvasElement.ownerDocument.body).findByText(t.errorPaymentProvider())).toBeVisible();
    await waitFor(() => expect(subscribe).toBeEnabled());
    await userEvent.click(subscribe);
    await waitFor(() => expect(actions.createSubscriptionAction).toHaveBeenCalledTimes(2));
    const input = actions.createSubscriptionAction.mock.calls[0][0];
    await expect(input).toEqual({ teamId: BILLING_PREVIEW_TEAM_ID, planId: paidPlanId, interval: "month", requestKey: expect.any(String), discount: { code: "PREVIEW" } });
    await expect(actions.createSubscriptionAction.mock.calls[1][0]).toEqual(input);
    await expect(actions.startTrialSetupAction).not.toHaveBeenCalled();
  },
};

export const CurrentPlanCancellation: Story = {
  tags: [],
  args: { currentPlanId: paidPlanId, currentInterval: "month", status: "active", isTrialEligible: false, planExpiresAt: new Date("2030-02-01T00:00:00Z") },
  async play({ canvasElement, globals }) {
    const { billing: t, common } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (!PAID_PLAN_IDS.length) {
      await assertFreeCatalogFallback({ canvasElement, billing: t });
      return;
    }
    const trigger = canvas.getByRole("button", { name: t.cancelSubscription() });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("alertdialog", { name: t.confirmCancelTitle() });
    await expect(dialog).toHaveAccessibleDescription(t.confirmCancelDescription());
    await userEvent.click(within(dialog).getByRole("button", { name: common.cancel() }));
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(actions.cancelSubscriptionAction).not.toHaveBeenCalled();
    await userEvent.click(trigger);
    await body.findByRole("alertdialog", { name: t.confirmCancelTitle() });
  },
};

export const EndingSubscription: Story = {
  tags: [],
  args: { currentPlanId: paidPlanId, currentInterval: "month", status: "active", cancelAtPeriodEnd: true, isTrialEligible: false },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (!PAID_PLAN_IDS.length) {
      await assertFreeCatalogFallback({ canvasElement, billing: t });
      return;
    }
    await expect(canvas.getByText(t.cancelScheduled())).toBeVisible();
    await expect(canvas.queryByRole("button", { name: t.cancelSubscription() })).not.toBeInTheDocument();
    if (IS_YEARLY_BILLING_ENABLED) {
      await userEvent.click(canvas.getByRole("tab", { name: new RegExp(t.billingIntervalYearly()) }));
      await expect(canvas.queryByRole("button", { name: t.switchToYearly() })).not.toBeInTheDocument();
    }
  },
};

export const PastDueRecovery: Story = {
  args: { currentPlanId: paidPlanId, currentInterval: "month", status: "past_due", needsPaymentAction: true, isTrialEligible: false },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.pastDuePaymentDescription())).toBeVisible();
    await expect(canvas.getByRole("button", { name: t.completePayment() })).toBeEnabled();
    await userEvent.click(canvas.getByRole("button", { name: t.cancelSubscription() }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("alertdialog", { name: t.confirmCancelTitle() });
    await expect(dialog).toHaveAccessibleDescription(t.confirmCancelNowDescription());
    await expect(actions.resumePaymentAction).not.toHaveBeenCalled();
  },
};

export const TrialReturnStillPending: Story = {
  parameters: { paymentQuery: "?setup_intent=seti_preview&redirect_status=processing" },
  async beforeEach({ globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    actions.completeTrialAction.mockResolvedValue({ serverError: { code: "BAD_REQUEST", reason: TRIAL_SETUP_PENDING_REASON, message: t.trialSetupPending() } });
  },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    await waitFor(() => expect(actions.completeTrialAction).toHaveBeenCalledWith({ teamId: BILLING_PREVIEW_TEAM_ID, setupIntentId: "seti_preview" }));
    await expect(await within(canvasElement.ownerDocument.body).findByText(t.trialSetupPending())).toBeVisible();
    await expect(onUrlUpdate).not.toHaveBeenCalled();
    await expect(actions.getTeamBillingAction).not.toHaveBeenCalled();
    await expect(within(canvasElement).queryByText(t.subscriptionActive())).not.toBeInTheDocument();
  },
};

export const DarkRecovery: Story = { ...PastDueRecovery, globals: { theme: "dark" } };

export const BrowserReturnAwaitsVerifiedSubscription: Story = {
  parameters: { paymentQuery: "?payment_intent=pi_preview&redirect_status=succeeded" },
  beforeEach() {
    actions.getTeamBillingAction.mockResolvedValue({ data: {
      planId: paidPlanId, planName: TEAM_PLANS[paidPlanId].name, status: "incomplete", interval: "month",
      addons: {}, planExpiresAt: null, cancelAtPeriodEnd: false, needsPaymentAction: true,
    } });
  },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    await expect(await within(canvasElement).findByText(t.activating())).toBeVisible();
    await waitFor(() => expect(actions.getTeamBillingAction).toHaveBeenCalledWith({ params: { teamId: BILLING_PREVIEW_TEAM_ID } }), { timeout: 4000 });
    await expect(within(canvasElement).getByText(t.activating())).toBeVisible();
    await expect(within(canvasElement.ownerDocument.body).queryByText(t.subscriptionActive())).not.toBeInTheDocument();
  },
};

export const ConfirmCancellationAtPeriodEnd: Story = {
  ...CurrentPlanCancellation,
  beforeEach() {
    actions.cancelSubscriptionAction.mockResolvedValue({ data: { success: true, canceledNow: false } });
  },
  async play({ canvasElement, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    if (!PAID_PLAN_IDS.length) {
      await assertFreeCatalogFallback({ canvasElement, billing: t });
      return;
    }
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.cancelSubscription() }));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("alertdialog", { name: t.confirmCancelTitle() });
    await userEvent.click(within(dialog).getByRole("button", { name: t.confirmCancelAction() }));
    await waitFor(() => expect(actions.cancelSubscriptionAction).toHaveBeenCalledWith({ teamId: BILLING_PREVIEW_TEAM_ID, atPeriodEnd: true }));
    await expect(await body.findByText(t.cancelScheduled())).toBeVisible();
  },
};

async function assertFreeCatalogFallback({ canvasElement, billing }: {
  canvasElement: HTMLElement;
  billing: Awaited<ReturnType<typeof billingMessages>>["billing"];
}) {
  const canvas = within(canvasElement);
  await expect(canvas.getByText(billing.currentPlanBadge())).toBeVisible();
  await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
  await expect(canvas.queryByText(billing.cancelScheduled())).not.toBeInTheDocument();
  await expect(within(canvasElement.ownerDocument.body).queryByRole("alertdialog")).not.toBeInTheDocument();
  for (const action of Object.values(actions)) {
    await expect(action).not.toHaveBeenCalled();
  }
}
