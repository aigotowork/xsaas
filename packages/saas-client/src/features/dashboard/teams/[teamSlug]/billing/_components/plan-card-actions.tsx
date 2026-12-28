/** @aiPurpose Own plan action labels and confirmation presentation independently of checkout recovery and polling. */
"use client";

import { clientCommonMessages, clientDashboardBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@xsaas/ui/components/overlays/alert-dialog.tsx";
import type { BillingInterval } from "@xsaas/app/config/constants/plans.ts";
import { mustPayOrCancel } from "@xsaas/saas-server/modules/billing/subscriptions/model/lifecycle.ts";
import type { PlanCardAction } from "@xsaas/saas-server/modules/billing/plan-card-action.ts";

/** @aiPurpose Present payment recovery actions. @aiUsage Parent supplies native status, readiness and authorized callbacks. */
export function CompletePaymentCard({
  status,
  disabled,
  onCompletePayment,
  onCancelNow,
}: {
  status: string | null;
  disabled: boolean;
  onCompletePayment: () => void;
  onCancelNow: () => void;
}) {
  const t = useMessages(clientDashboardBillingMessages);

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle>{t.completePaymentTitle()}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t.format(mustPayOrCancel(status) ? "pastDuePaymentDescription" : "completePaymentDescription")}
        </p>
        <div className="grid shrink-0 gap-2 sm:grid-flow-col">
          <Button onClick={onCompletePayment} disabled={disabled}>
            {t.completePayment()}
          </Button>
          {mustPayOrCancel(status) && (
            <CancelSubscriptionButton
              disabled={disabled}
              description={t.confirmCancelNowDescription()}
              onConfirm={onCancelNow}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** @aiPurpose Present the selected native plan action and cancellation confirmation. @aiUsage Pass selectPlanCardAction output; this view does not decide eligibility or execute Actions. */
export function PlanCardActionButton({
  action,
  planName,
  trialDays,
  billingInterval,
  disabled,
  onChangePlan,
  onCancel,
  onSubscribe,
  onStartTrial,
}: {
  action: PlanCardAction;
  planName: string;
  trialDays: number;
  billingInterval: BillingInterval;
  disabled: boolean;
  onChangePlan: () => void;
  onCancel: () => void;
  onSubscribe: () => void;
  onStartTrial: () => void;
}) {
  const t = useMessages(clientDashboardBillingMessages);

  if (action === "none") {
    return null;
  }
  if (action === "cancelScheduled") {
    return <p className="pt-2 text-xs text-muted-foreground">{t.cancelScheduled()}</p>;
  }
  if (action === "cancelAtPeriodEnd") {
    return (
      <div className="pt-2">
        <CancelSubscriptionButton
          disabled={disabled}
          description={t.confirmCancelDescription()}
          onConfirm={onCancel}
        />
      </div>
    );
  }

  const buttons = {
    switchInterval: {
      label: t.format(billingInterval === "year" ? "switchToYearly" : "switchToMonthly"),
      variant: "outline",
      onClick: onChangePlan,
    },
    changePlan: { label: t.changeToPlan( { plan: planName }), variant: "outline", onClick: onChangePlan },
    startTrial: { label: t.startFreeTrial( { days: trialDays }), variant: "default", onClick: onStartTrial },
    subscribe: { label: t.subscribe(), variant: "default", onClick: onSubscribe },
  } as const;
  const button = buttons[action];

  return (
    <div className="pt-2">
      <Button variant={button.variant} className="w-full" disabled={disabled} onClick={button.onClick}>
        {button.label}
      </Button>
    </div>
  );
}

function CancelSubscriptionButton({
  disabled,
  description,
  onConfirm,
}: {
  disabled: boolean;
  description: string;
  onConfirm: () => void;
}) {
  const t = useMessages(clientDashboardBillingMessages);
  const tCommon = useMessages(clientCommonMessages);

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="outline" className="w-full" disabled={disabled} />
        }
      >
        {t.cancelSubscription()}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t.confirmCancelTitle()}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tCommon.cancel()}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t.confirmCancelAction()}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

