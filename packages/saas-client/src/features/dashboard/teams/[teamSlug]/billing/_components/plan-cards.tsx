/** @aiPurpose Coordinate native plan selection, checkout recovery and confirmed subscription polling. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientCommonMessages, clientDashboardBillingMessages, clientErrorsMessages, clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useRef, useState } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useFormatter, useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { toast } from "sonner";

import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";
import { paidSubscriptionCheckoutSchema } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@xsaas/ui/components/overlays/dialog.tsx";
import { ConfirmIcon as Check } from "@xsaas/ui/assets/families/icons/actions.ts";

import { Tabs, TabsList, TabsTrigger } from "@xsaas/ui/components/navigation/tabs.tsx";
import { IS_YEARLY_BILLING_ENABLED, TEAM_PLANS, TEAM_PLAN_IDS, YEARLY_DISCOUNT_PERCENT, getPlanAmount, type BillingInterval, type TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import { getStripeSubscriptionTransitionPolicy } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { useIntervalWhen } from "@xsaas/saas-client/hooks/use-interval-when.ts";
import { createSubscriptionAction, startTrialSetupAction, completeTrialAction, changePlanAction, cancelSubscriptionAction, resumePaymentAction, getTeamBillingAction } from "@xsaas/app/generated/browser/billing.ts";
import { classifyTrialCompletionFailure, type PaymentReturnAction, type PaymentReturnOutcome, type TrialReturn } from "@xsaas/saas-server/modules/billing/payment-return.ts";
import { selectPlanCardAction } from "@xsaas/saas-server/modules/billing/plan-card-action.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { usePaymentReturn } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/use-payment-return.ts";
import { CompletePaymentCard, PlanCardActionButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/plan-card-actions.tsx";
import { lazy, Suspense } from "react";

// Stripe Elements only mounts inside the checkout dialog. A static import would put it on the
// client-reference preload path vinext walks on every cold isolate.
const StripePaymentForm = lazy(async () => ({
  default: (await import("./stripe-payment-form")).StripePaymentForm,
}));

const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 10;

import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";

interface PlanCardsProps {
  workspaceKind: WorkspaceKind;
  teamId: string;
  currentPlanId: TeamPlanId;
  // Billing interval of the team's current subscription; null when free/unknown.
  currentInterval: BillingInterval | null;
  status: string | null;
  planExpiresAt: Date | null;
  cancelAtPeriodEnd: boolean;
  needsPaymentAction: boolean;
  canManage: boolean;
  isTrialEligible: boolean;
}

interface PaymentDialogState {
  clientSecret: string;
  currency: string;
  planName: string;
  priceLabel: string;
  trialDays?: number;
  titleKey: "paymentDialogTitle" | "completePaymentDialogTitle";
}

/** @aiPurpose Coordinate workspace plan actions and payment recovery. @aiUsage Pass the authorized subscription snapshot; native policy selects actions and server confirmation controls activation. */
export function PlanCards({
  teamId,
  workspaceKind,
  currentPlanId,
  currentInterval,
  status,
  planExpiresAt,
  cancelAtPeriodEnd,
  needsPaymentAction,
  canManage,
  isTrialEligible,
}: PlanCardsProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const tCommon = useMessages(clientCommonMessages);
  const tErrors = useMessages(clientErrorsMessages);
  const tPromotion = useMessages(clientPromotionCustomerMessages);
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const checkoutEnabled = usePublicConfigStore((state) => state.publicConfig?.isBillingCheckoutEnabled ?? false);
  const [paymentDialog, setPaymentDialog] = useState<PaymentDialogState | null>(null);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(currentInterval ?? "month");
  const [isActivating, setIsActivating] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const checkoutRequestRef = useRef<{ payload: string; requestKey: string } | null>(null);
  const activationPollAttemptRef = useRef(0);
  const isActivationPollPendingRef = useRef(false);

  useEffect(() => {
    const stored = readStoredCheckoutRequest({ teamId });
    if (!stored) {
      return;
    }
    try {
      const payload: unknown = JSON.parse(stored.payload);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return;
      }
      const input = paidSubscriptionCheckoutSchema.safeParse({ ...payload, requestKey: stored.requestKey });
      if (input.success && input.data.teamId === teamId) {
        checkoutRequestRef.current = stored;
        setDiscountCode(input.data.discount?.code ?? "");
        setBillingInterval(input.data.interval);
      }
    } catch {
      // An invalid browser draft cannot replace the current checkout selection.
    }
  }, [teamId]);

  function clearCheckoutRequest() {
    checkoutRequestRef.current = null;
    try {
      sessionStorage.removeItem(`billing-checkout:${teamId}`);
    } catch {
      // Restricted storage must not prevent completion of a verified payment.
    }
  }

  const hasActiveSubscription =
    currentPlanId !== "free"
    && Boolean(getStripeSubscriptionTransitionPolicy(status)?.grantsPaidAccess);
  const currentPlanPeriodLabel = planExpiresAt && (status === "active" || status === "trialing")
    ? t.format(
        status === "trialing"
          ? "trialEndsOn"
          : cancelAtPeriodEnd
            ? "endsOn"
            : "renewsOn",
        {
          date: format.dateTime(planExpiresAt, {
            year: "numeric",
            month: "short",
            day: "numeric",
          }),
        },
      )
    : null;

  const { execute: executeChange, isExecuting: isChanging } = useAction(changePlanAction, {
    onSuccess: () => {
      toast.success(t.subscriptionActive());
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError?.message ?? t.errorPaymentProvider()),
  });

  const { execute: executeCancel, isExecuting: isCanceling } = useAction(cancelSubscriptionAction, {
    onSuccess: ({ data }) => {
      toast.success(t.format(data?.canceledNow ? "subscriptionCanceled" : "cancelScheduled"));
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError?.message ?? t.errorPaymentProvider()),
  });

  const { executeAsync: subscribeAsync, isExecuting: isSubscribing } = useAction(createSubscriptionAction);
  const { executeAsync: startTrialSetupAsync, isExecuting: isStartingTrial } = useAction(startTrialSetupAction);
  const { executeAsync: completeTrialAsync, isExecuting: isCompletingTrial } = useAction(completeTrialAction);
  const { executeAsync: resumeAsync, isExecuting: isResuming } = useAction(resumePaymentAction);
  const { executeAsync: getSubscriptionAsync } = useAction(getTeamBillingAction);

  const clearPaymentReturn = usePaymentReturn({ onReturn: handlePaymentReturn });

  const busy = isChanging || isCanceling || isSubscribing || isStartingTrial || isCompletingTrial || isResuming || isActivating;

  const stopActivationPolling = useIntervalWhen(
    () => {
      void checkSubscriptionStatus();
    },
    { ms: POLL_INTERVAL_MS, when: isActivating }
  );

  function finishActivationPolling(isActive: boolean) {
    stopActivationPolling();
    setIsActivating(false);
    if (isActive) {
      clearCheckoutRequest();
      toast.success(t.subscriptionActive());
    }
    router.refresh();
  }

  async function checkSubscriptionStatus() {
    if (isActivationPollPendingRef.current) {
      return;
    }

    isActivationPollPendingRef.current = true;
    activationPollAttemptRef.current += 1;

    try {
      const result = await getSubscriptionAsync({ params: { teamId } });
      const currentStatus = result?.data?.status;
      if (currentStatus === "active" || currentStatus === "trialing") {
        finishActivationPolling(true);
        return;
      }

      if (activationPollAttemptRef.current >= POLL_MAX_ATTEMPTS) {
        // Refresh after the timeout so the page still reflects the latest webhook state.
        finishActivationPolling(false);
      }
    } finally {
      isActivationPollPendingRef.current = false;
    }
  }

  // Subscribe, trial setup and "complete payment" all return a client secret and open
  // the same Payment Element dialog; share the result-handling here.
  function openPaymentDialogFromResult({ planId, interval, result, options }: {
    planId: TeamPlanId;
    interval: BillingInterval;
    result: { serverError?: { message?: string }; data?: { clientSecret?: string | null; paymentComplete?: boolean; initialAmountMinor?: number; currency?: string } } | undefined;
    options?: Partial<Pick<PaymentDialogState, "trialDays" | "titleKey">>;
  }) {
    if (result?.serverError) {
      toast.error(result.serverError.message ?? t.errorPaymentProvider());
      // A refusal can save a newer status from Stripe; show it.
      router.refresh();
      return;
    }
    if (result?.data?.paymentComplete) {
      clearCheckoutRequest();
      setPaymentDialog(null);
      toast.success(t.subscriptionActive());
      router.refresh();
      return;
    }
    const clientSecret = result?.data?.clientSecret;
    if (!clientSecret) {
      toast.error(t.errorNoClientSecret());
      return;
    }
    const plan = TEAM_PLANS[planId];
    const amount = getPlanAmount({ plan, interval });
    setPaymentDialog({
      clientSecret,
      currency: plan.currency,
      planName: plan.name,
      priceLabel: result?.data?.initialAmountMinor !== undefined
        ? tPromotion.discountInitialPayment( { amount: formatPrice({ amount: result.data.initialAmountMinor, currency: result.data.currency ?? plan.currency, locale }) })
        : t.recurringPrice.markup({
          price: formatPrice({ amount, currency: plan.currency, locale }),
          interval,
          period: (chunks) => chunks,
        }),
      titleKey: "paymentDialogTitle",
      ...options,
    });
  }

  async function handleSubscribe(planId: TeamPlanId) {
    const discount = discountCode.trim() ? { code: discountCode.trim() } : undefined;
    const payload = JSON.stringify({ teamId, planId, interval: billingInterval, discount });
    const storageKey = `billing-checkout:${teamId}`;
    const previous = readStoredCheckoutRequest({ teamId }) ?? checkoutRequestRef.current;
    const request = previous?.payload === payload ? previous : { payload, requestKey: createRandomId() };
    checkoutRequestRef.current = request;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(request));
    } catch {
      // The mounted view retains the request when browser storage is unavailable.
    }
    openPaymentDialogFromResult({ planId, interval: billingInterval,
      result: await subscribeAsync({ teamId, planId, interval: billingInterval, requestKey: request.requestKey, discount }),
    });
  }

  async function handleStartTrial(planId: TeamPlanId) {
    openPaymentDialogFromResult({ planId, interval: billingInterval,
      result: await startTrialSetupAsync({ teamId, planId, interval: billingInterval }),
      options: { trialDays: TEAM_PLANS[planId].trialDays },
    });
  }

  async function handleCompletePayment() {
    openPaymentDialogFromResult({ planId: currentPlanId, interval: currentInterval ?? "month",
      result: await resumeAsync({ teamId }), options: { titleKey: "completePaymentDialogTitle" },
    });
  }

  // Shared by the inline confirm and the return from a redirect-based payment method.
  // The outcome tells a return whether a reload may run it again.
  async function finishCheckout({ trial }: { trial: TrialReturn | null }): Promise<PaymentReturnOutcome> {
    // Trials only start once the server verifies the confirmed SetupIntent and creates
    // the subscription; a verified card is a hard requirement for trial access.
    if (trial) {
      const result = await completeTrialAsync({ teamId, setupIntentId: trial.setupIntentId }).catch(() => undefined);
      if (!result?.data?.success) {
        const failure = classifyTrialCompletionFailure({
          code: result?.serverError?.code,
          reason: result?.serverError?.reason,
        });
        if (failure === "pending") {
          toast.info(t.trialSetupPending());
          return "retry";
        }
        toast.error(result?.serverError?.message ?? tErrors.unexpected());
        return failure;
      }
    }
    setPaymentDialog(null);
    activationPollAttemptRef.current = 0;
    setIsActivating(true);
    return "final";
  }

  // Only a trial dialog confirms a SetupIntent, so a confirmed one always completes a trial.
  async function handlePaymentSuccess(confirmedSetup: TrialReturn | null) {
    const outcome = await finishCheckout({ trial: confirmedSetup });
    // This checkout replaces any return still in the query; a reload must not retry the old one.
    if (outcome === "final") {
      clearPaymentReturn();
    }
  }

  async function handlePaymentReturn(action: PaymentReturnAction): Promise<PaymentReturnOutcome> {
    if (action.kind === "failed") {
      toast.error(t.paymentFailed());
      return "final";
    }
    if (action.kind === "trialPending" || action.kind === "completeTrial") {
      return finishCheckout({ trial: { setupIntentId: action.setupIntentId } });
    }
    if (action.kind === "poll") {
      return finishCheckout({ trial: null });
    }
    return "final";
  }

  return (
    <div className="space-y-6">
      {needsPaymentAction && canManage && (
        <CompletePaymentCard
          status={status}
          disabled={busy}
          onCompletePayment={handleCompletePayment}
          onCancelNow={() => executeCancel({ teamId, atPeriodEnd: false })}
        />
      )}

      {isActivating && (
        <p className="text-sm text-muted-foreground">{t.activating()}</p>
      )}

      {IS_YEARLY_BILLING_ENABLED && (
        <Tabs
          value={billingInterval}
          onValueChange={(value) => setBillingInterval(value as BillingInterval)}
          className="flex justify-center"
        >
          <TabsList>
            <TabsTrigger value="month">{t.billingIntervalMonthly()}</TabsTrigger>
            <TabsTrigger value="year">
              {t.billingIntervalYearly()}
              {(YEARLY_DISCOUNT_PERCENT ?? 0) > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-2 border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  {t.yearlySaveBadge( { percent: YEARLY_DISCOUNT_PERCENT ?? 0 })}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {canManage && !hasActiveSubscription && (
        <CheckoutDiscountInput value={discountCode} disabled={busy} onChange={setDiscountCode} label={tPromotion.discountCode()} />
      )}

      {!checkoutEnabled && <p className="text-sm text-muted-foreground">{t.checkoutDisabledNotice()}</p>}

      <div className="grid gap-6 md:grid-cols-3">
        {TEAM_PLAN_IDS.map((planId) => {
          const plan = TEAM_PLANS[planId];
          const isCurrent = planId === currentPlanId;
          const isFree = plan.amount === 0;
          const amount = getPlanAmount({ plan, interval: billingInterval });
          const priceLabel = isFree ? t.freePrice() : formatPrice({ amount, currency: plan.currency, locale });
          // Whether the toggle matches the interval the team already pays on; legacy rows
          // without a recorded interval are treated as matching so no switch is offered.
          const matchesCurrentInterval = currentInterval === null || billingInterval === currentInterval;
          // Offer the trial only where subscribing would actually start one: an eligible
          // team with no subscription yet (plan changes keep the current billing cycle).
          const offersTrial = Boolean(plan.trialDays) && isTrialEligible && !hasActiveSubscription && !discountCode.trim();
          // Marketing copy is optional per plan: a downstream plan without a planContent
          // catalog entry still renders, just with the limits list alone.
          const description = workspaceKind !== "personal" && t.format.has(`planContent.${planId}.description`)
            ? t.format(`planContent.${planId}.description`)
            : null;
          return (
            <Card key={planId} className={isCurrent ? "border-primary" : undefined}>
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  {isCurrent
                    ? <Badge variant="secondary">{t.currentPlanBadge()}</Badge>
                    : offersTrial && <Badge variant="outline">{t.trialBadge( { days: plan.trialDays ?? 0 })}</Badge>}
                </div>
                {description && (
                  <p className="text-sm text-muted-foreground">{description}</p>
                )}
                <div className="text-3xl font-bold">
                  {isFree ? priceLabel : t.recurringPrice.rich({
                    price: priceLabel,
                    interval: billingInterval,
                    period: (chunks) => <span className="text-base font-normal text-muted-foreground">{chunks}</span>,
                  })}
                </div>
                {!isFree && billingInterval === "year" && (
                  <p className="text-xs text-muted-foreground">
                    {t.yearlyEquivalentNote( {
                      price: formatPrice({ amount: Math.round(amount / 12), currency: plan.currency, locale }),
                    })}
                  </p>
                )}
                {isCurrent && currentPlanPeriodLabel && (
                  <p className="text-sm font-medium text-foreground">
                    {currentPlanPeriodLabel}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <PlanFeatures planId={planId} workspaceKind={workspaceKind} />

                <PlanCardActionButton
                  action={selectPlanCardAction({
                    canManage,
                    checkoutEnabled,
                    isFree,
                    isCurrent,
                    status,
                    hasActiveSubscription,
                    cancelAtPeriodEnd,
                    matchesCurrentInterval,
                    offersTrial,
                  })}
                  planName={plan.name}
                  trialDays={plan.trialDays ?? 0}
                  billingInterval={billingInterval}
                  disabled={busy}
                  onChangePlan={() => executeChange({ teamId, planId, interval: billingInterval })}
                  onCancel={() => executeCancel({ teamId, atPeriodEnd: true })}
                  onSubscribe={() => handleSubscribe(planId)}
                  onStartTrial={() => handleStartTrial(planId)}
                />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={paymentDialog !== null} onOpenChange={(open) => !open && setPaymentDialog(null)}>
        <DialogContent closeLabel={tCommon.close()} className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {paymentDialog ? t.format(paymentDialog.titleKey, { plan: paymentDialog.planName }) : ""}
            </DialogTitle>
          </DialogHeader>
          {paymentDialog && (
            <Suspense fallback={null}><StripePaymentForm
              clientSecret={paymentDialog.clientSecret}
              currency={paymentDialog.currency}
              planName={paymentDialog.planName}
              priceLabel={paymentDialog.priceLabel}
              trialDays={paymentDialog.trialDays}
              onSuccess={handlePaymentSuccess}
              onCancel={() => setPaymentDialog(null)}
            /></Suspense>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlanFeatures({ planId, workspaceKind }: { planId: TeamPlanId; workspaceKind: WorkspaceKind }) {
  const t = useMessages(clientDashboardBillingMessages);
  const plan = TEAM_PLANS[planId];
  // Marketing copy is optional in downstream plan catalogs.
  const rawFeatures = t.format.has(`planContent.${planId}.features`)
    ? t.format.raw(`planContent.${planId}.features`)
    : null;
  const featureBullets: string[] = Array.isArray(rawFeatures) ? rawFeatures : [];

  return (
    <ul className="space-y-2 text-sm text-muted-foreground">
      {workspaceKind !== "personal" && (
        <li className="flex items-center gap-2">
          <Check className="h-4 w-4 text-primary" /> {t.seatsFeature( { seats: plan.limits.seats })}
        </li>
      )}
      <li className="flex items-center gap-2">
        <Check className="h-4 w-4 text-primary" /> {t.projectsFeature( { projects: plan.limits.projects })}
      </li>
      {featureBullets.map((feature) => (
        <li key={feature} className="flex items-center gap-2">
          <Check className="h-4 w-4 text-primary" /> {feature}
        </li>
      ))}
    </ul>
  );
}

function CheckoutDiscountInput({ value, disabled, onChange, label }: { value: string; disabled: boolean; onChange: (value: string) => void; label: string }) {
  return (
    <div className="flex max-w-sm flex-col gap-2">
      <Label htmlFor="billing-discount-code">{label}</Label>
      <Input id="billing-discount-code" value={value} disabled={disabled} maxLength={DISCOUNT_RESOURCE_LIMITS.codeLength}
        autoComplete="off" onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function readStoredCheckoutRequest({ teamId }: { teamId: string }): { payload: string; requestKey: string } | null {
  try {
    const text = sessionStorage.getItem(`billing-checkout:${teamId}`);
    const stored: unknown = text ? JSON.parse(text) : null;
    if (stored && typeof stored === "object" && "payload" in stored && typeof stored.payload === "string"
      && "requestKey" in stored && typeof stored.requestKey === "string") {
      return { payload: stored.payload, requestKey: stored.requestKey };
    }
  } catch {
    // Restricted or invalid browser storage falls back to the mounted view's receipt.
  }
  return null;
}
