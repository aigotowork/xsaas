"use client";
import { clientAuthCommonMessages, clientAuthEmailVerificationDialogMessages, clientAuthVerifyEmailMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import { sendVerificationAction } from "@xsaas/app/generated/browser/identity.ts";
import { forgotPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Captcha } from "@xsaas/saas-client/features/shared/verification/captcha.tsx";
import { usePublicAuthFeatureState } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS, REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { useSearchParams } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { toast } from "sonner";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { verifyEmailAction } from "@xsaas/app/generated/browser/verify-email.ts";
import { verifyEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/verify-email.schema.ts";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";
import { AuthStatusCard } from "@xsaas/saas-client/features/auth/_components/auth-status-card.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Redeem an email proof or request a fresh verification email. @aiUsage Render at /verify-email; the token query selects redemption and email prefills anonymous resend. */
export default function VerifyEmailClientComponent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const lastAttemptedToken = useRef<string | null>(null);
  const t = useMessages(clientAuthVerifyEmailMessages);
  const tCommon = useMessages(clientAuthCommonMessages);

  const { execute: handleVerification, isExecuting, result } = useAppAction({
    action: verifyEmailAction,
    feedback: {
      loading: t.toastVerifying(),
      success: t.toastVerifySuccess(),
      error: t.toastVerifyFailed(),
    },
    onSuccess: () => {
      router.refresh();
      router.push(REDIRECT_AFTER_SIGN_IN);
    },
  });
  const error = result.serverError;

  useEffect(() => {
    if (token && lastAttemptedToken.current !== token) {
      const result = verifyEmailSchema.safeParse({ token });
      if (result.success) {
        lastAttemptedToken.current = token;
        handleVerification(result.data);
      } else {
        toast.error(t.toastInvalidToken());
        router.push("/sign-in");
      }
    }
  }, [token]);

  if (!token) {
    return <VerificationRequestForm email={searchParams.get("email") ?? ""} />;
  }

  if (isExecuting) {
    return (
      <AuthStatusCard
        title={t.verifyingTitle()}
        description={t.verifyingDescription()}
        headerClassName="text-center"
        headerContent={<Spinner size="large" />}
      />
    );
  }

  if (error) {
    return (
      <AuthStatusCard
        title={t.failedTitle()}
        description={error?.message || t.failedDescription()}
        actionLabel={tCommon.backToSignIn()}
        onAction={() => router.push("/sign-in")}
      />
    );
  }

  return (
    <AuthStatusCard title={t.verifyingTitle()} description={t.verifyingDescription()} headerClassName="text-center" headerContent={<Spinner size="large" />} />
  );
}

interface VerificationRequestFormProps {
  email: string;
}

function VerificationRequestForm({ email }: VerificationRequestFormProps) {
  const router = useRouter();
  const t = useMessages(clientAuthVerifyEmailMessages);
  const tCommon = useMessages(clientAuthCommonMessages);
  const tDialog = useMessages(clientAuthEmailVerificationDialogMessages);
  const { isTurnstileEnabled } = usePublicAuthFeatureState();
  const captcha = useRef<TurnstileInstance>(null);
  const form = useForm<z.output<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email, captchaToken: "" },
  });
  const captchaToken = useWatch({ control: form.control, name: "captchaToken" });
  const { execute, isExecuting } = useAppAction({
    action: sendVerificationAction,
    feedback: { loading: tDialog.toastSending(), success: tDialog.toastSent() },
    onSettled: () => {
      form.setValue("captchaToken", "");
      captcha.current?.reset();
    },
  });

  return (
    <AuthStatusCard
      title={tDialog.title()}
      description={email ? tDialog.description({ email, hours: Math.floor(EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS / 3600) }) : t.requestDescription()}
      actionLabel={tCommon.backToSignIn()}
      onAction={() => router.push("/sign-in")}
    >
      <Form {...form}>
        <form method="post" onSubmit={form.handleSubmit((input) => execute(input))} className="grid gap-4 mb-4">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tCommon.emailLabel()}</FormLabel>
                <FormControl><Input type="email" autoComplete="email" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Captcha
            ref={captcha}
            onSuccess={(token) => form.setValue("captchaToken", token)}
            onExpire={() => form.setValue("captchaToken", "")}
            validationError={form.formState.errors.captchaToken?.message}
          />
          <Button type="submit" disabled={isExecuting || Boolean(isTurnstileEnabled && !captchaToken)}>
            {isExecuting ? tDialog.sending() : tDialog.resend()}
          </Button>
        </form>
      </Form>
    </AuthStatusCard>
  );
}
