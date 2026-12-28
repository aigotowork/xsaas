/** @aiPurpose Exercise real Stripe Elements readiness and cancellation while keeping provider confirmation outside Storybook. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { DEFAULT_PLAN_ID, PAID_PLAN_IDS, TEAM_PLANS, getPlanAmount } from "@xsaas/app/config/constants/plans.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { StripePaymentForm } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/stripe-payment-form.tsx";
import { billingMessages, prepareBillingPreview } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing.fixture.ts";

const plan = TEAM_PLANS[PAID_PLAN_IDS[0] ?? DEFAULT_PLAN_ID];
const meta = {
  title: "Billing/Customer/Payment readiness",
  component: StripePaymentForm,
  args: { clientSecret: "pi_preview_secret_local", currency: plan.currency, planName: plan.name, priceLabel: "", onSuccess: fn(), onCancel: fn() },
  beforeEach() {
    return prepareBillingPreview();
  },
  loaders: [async ({ globals }) => ({ billingTerms: await billingMessages(globals.locale) })],
  render: (args, { loaded }) => <StripePaymentForm {...args} priceLabel={formatPrice({ amount: getPlanAmount({ plan, interval: "month" }), currency: plan.currency, locale: loaded.billingTerms.locale })} />,
  parameters: { docs: { description: { component: "Mounts the real Stripe Elements provider with stripe=null (no publishable key). The form displays plan terms, permits cancel, and refuses confirmation until stripe/elements are ready. No Stripe script, iframe or request is created. Intent confirmation, bank verification and webhook-paid activation remain native integration boundaries." } } },
} satisfies Meta<typeof StripePaymentForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PaymentProviderUnavailable: Story = {
  async play({ canvasElement, args, globals }) {
    const { billing: t, common } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.payNow() })).toBeDisabled();
    const cancel = canvas.getByRole("button", { name: common.cancel() });
    cancel.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onCancel).toHaveBeenCalledTimes(1);
    await expect(args.onSuccess).not.toHaveBeenCalled();
  },
};

export const TrialCollectsCardWithoutCharging: Story = {
  ...PaymentProviderUnavailable,
  tags: [],
  args: { clientSecret: "seti_preview_secret_local", trialDays: plan.trialDays },
  async play({ canvasElement, args, globals }) {
    const { billing: t } = await billingMessages(globals.locale);
    const canvas = within(canvasElement);
    if (!plan.trialDays) {
      await expect(canvas.getByRole("button", { name: t.payNow() })).toBeDisabled();
      await expect(canvas.queryByRole("button", { name: t.startTrialAction() })).not.toBeInTheDocument();
      await expect(canvas.queryByText(t.trialPaymentNote({ days: 0 }))).not.toBeInTheDocument();
      await expect(args.onSuccess).not.toHaveBeenCalled();
      await expect(args.onCancel).not.toHaveBeenCalled();
      return;
    }
    await expect(canvas.getByText(t.trialPaymentNote({ days: plan.trialDays ?? 0 }))).toBeVisible();
    await expect(canvas.getByRole("button", { name: t.startTrialAction() })).toBeDisabled();
    await expect(args.onSuccess).not.toHaveBeenCalled();
  },
};
