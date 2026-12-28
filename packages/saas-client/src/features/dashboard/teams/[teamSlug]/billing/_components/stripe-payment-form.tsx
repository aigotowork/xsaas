"use client";
import { clientCommonMessages, clientDashboardBillingMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState, useMemo } from "react";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { PaymentElement, useStripe, useElements, Elements } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe, type StripeElements, type StripeElementsOptions } from "@stripe/stripe-js";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { Card, CardContent } from "@xsaas/ui/components/data-display/card.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { classifyConfirmedIntentStatus, getMicrodepositVerificationUrl } from "@xsaas/saas-server/modules/billing/confirm-outcome.ts";
import { buildPaymentReturnUrl, type TrialReturn } from "@xsaas/saas-server/modules/billing/payment-return.ts";

interface StripePaymentFormProps {
  clientSecret: string;
  // The plan currency. Setup mode passes it to Stripe, which then hides the payment methods
  // that cannot pay the subscription (a SetupIntent itself has no currency).
  currency: string;
  planName: string;
  priceLabel: string;
  // Trial checkouts collect a payment method without charging; the length drives the
  // "you won't be charged today" copy and is 0/undefined for immediate payments.
  trialDays?: number;
  // Called once the intent succeeded or is processing. Setup mode passes the SetupIntent so
  // the parent can complete the trial server-side; payment mode passes null and the parent
  // polls until the webhook flips the team active.
  onSuccess: (confirmedSetup: TrialReturn | null) => void;
  onCancel: () => void;
}

// Trials have no upfront payment, so their client secret belongs to the subscription's
// pending SetupIntent and must be confirmed with confirmSetup instead of confirmPayment.
function isSetupIntentSecret(clientSecret: string): boolean {
  return clientSecret.startsWith("seti_");
}

function PaymentForm({
  clientSecret,
  planName,
  priceLabel,
  trialDays,
  onSuccess,
  onCancel,
}: Omit<StripePaymentFormProps, "currency">) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const t = useMessages(clientDashboardBillingMessages);
  const tCommon = useMessages(clientCommonMessages);
  const tErrors = useMessages(clientErrorsMessages);

  const isSetupMode = isSetupIntentSecret(clientSecret);
  const isTrial = isSetupMode && Boolean(trialDays);

  function notifyBankVerification(verificationUrl: string) {
    toast.info(t.bankVerificationPending(), {
      duration: Infinity,
      action: { label: t.verifyBankAccount(), onClick: () => window.open(verificationUrl, "_blank", "noopener") },
    });
    onCancel();
  }

  function failPayment(message: string | undefined) {
    toast.error(message || t.paymentFailed());
    setIsProcessing(false);
  }

  // Do NOT flip subscription state from the client — the server verifies the
  // SetupIntent (setup mode) or the webhook confirms the payment (payment mode).
  async function confirmSetupMode({ stripe, elements, confirmParams }: ConfirmContext) {
    // Deferred-intent Elements must validate and collect wallet data before the confirm.
    const { error: submitError } = await elements.submit();
    if (submitError) {
      failPayment(submitError.message);
      return;
    }
    const result = await stripe.confirmSetup({ elements, clientSecret, confirmParams, redirect: "if_required" });
    if (result.error) {
      failPayment(result.error.message);
      return;
    }
    // A closed modal is not a failure: keep the dialog open so the user can pick another method.
    if (classifyConfirmedIntentStatus(result.setupIntent.status) === "cancel") {
      setIsProcessing(false);
      return;
    }
    onSuccess({ setupIntentId: result.setupIntent.id });
  }

  async function confirmPaymentMode({ stripe, elements, confirmParams }: ConfirmContext) {
    const result = await stripe.confirmPayment({ elements, confirmParams, redirect: "if_required" });
    if (result.error) {
      failPayment(result.error.message);
      return;
    }
    // The microdeposits take days and the dialog has nothing more to do: say what comes next.
    const verificationUrl = getMicrodepositVerificationUrl(result.paymentIntent);
    if (verificationUrl) {
      notifyBankVerification(verificationUrl);
      return;
    }
    if (classifyConfirmedIntentStatus(result.paymentIntent.status) === "cancel") {
      setIsProcessing(false);
      return;
    }
    onSuccess(null);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      return;
    }

    setIsProcessing(true);

    try {
      // "if_required" keeps cards inline; only a redirect-based method uses return_url. The
      // browser builds it, so Stripe returns to the host that started the checkout.
      const context = { stripe, elements, confirmParams: { return_url: buildPaymentReturnUrl(window.location.href) } };
      await (isSetupMode ? confirmSetupMode(context) : confirmPaymentMode(context));
    } catch (error) {
      console.error("Payment error:", error);
      toast.error(error instanceof Error ? error.message : tErrors.unexpected());
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-primary/20">
        <CardContent className="pt-6">
          <div className="flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-2xl font-bold">{planName}</div>
              <div className="text-2xl font-bold text-primary">{priceLabel}</div>
            </div>
            <div className="h-px bg-border" />
            <div className="text-xs text-muted-foreground space-y-2">
              {isTrial && <p>{t.trialPaymentNote( { days: trialDays ?? 0 })}</p>}
              <p>{t.securePaymentInfo()}</p>
              <p>{t.paymentDetailsInfo()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <form method="post" onSubmit={handleSubmit} className="space-y-8">
        <PaymentElement />
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isProcessing}
          >
            {tCommon.cancel()}
          </Button>
          <Button
            type="submit"
            disabled={isProcessing || !stripe || !elements}
            className="px-8"
          >
            {isProcessing ? t.processing() : isTrial ? t.startTrialAction() : t.payNow()}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** @aiPurpose Collect native Stripe confirmation inside the billing dialog.
 * @aiUsage Mount inside Stripe Elements with the authorized client secret and caller callbacks. */
export function StripePaymentForm(props: StripePaymentFormProps) {
  const locale = useLocale();
  const { resolvedTheme: theme } = useTheme();
  const publishableKey = usePublicConfigStore((state) => state.publicConfig?.stripePublishableKey);
  const stripePromise = useMemo(
    () =>
      publishableKey
        ? loadStripe(publishableKey)
        : null,
    [publishableKey]
  );

  const { clientSecret, currency, ...formProps } = props;
  const appearanceTheme = theme === "dark" ? "night" : "stripe";
  const options = useMemo<StripeElementsOptions>(() => {
    const appearance = { theme: appearanceTheme } as const;
    // Setup mode uses deferred-intent Elements so Stripe filters methods by the plan currency;
    // `setupFutureUsage` matches the `usage` of the SetupIntent that startTrialSetupAction creates.
    if (isSetupIntentSecret(clientSecret)) {
      return { mode: "setup", currency: currency.toLowerCase(), setupFutureUsage: "off_session", appearance, locale };
    }
    return { clientSecret, appearance, locale };
  }, [clientSecret, currency, appearanceTheme, locale]);

  return (
    <Elements stripe={stripePromise} options={options}>
      <PaymentForm clientSecret={clientSecret} {...formProps} />
    </Elements>
  );
}

interface ConfirmContext {
  stripe: Stripe;
  elements: StripeElements;
  confirmParams: { return_url: string };
}
