/** @aiPurpose Coordinate reset-link requests with session email, captcha and retained success feedback. */
"use client";
import { clientAuthCommonMessages, clientAuthForgotPasswordMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { AuthStatusCard } from "@xsaas/saas-client/features/auth/_components/auth-status-card.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { forgotPasswordAction } from "@xsaas/app/generated/browser/forgot-password.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useForm, useWatch, type UseFormReturn } from "react-hook-form";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { Captcha } from "@xsaas/saas-client/features/shared/verification/captcha.tsx";
import { forgotPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";
import { usePublicAuthFeatureState } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useEffect, useRef, type RefObject } from "react";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

type ForgotPasswordSchema = z.output<typeof forgotPasswordSchema>;

/** @aiPurpose Request a password reset message through the canonical HTTP operation.
 * @aiUsage Mount at the forgot-password route with public configuration and validation providers. */
export default function ForgotPasswordClientComponent() {
  const { session } = useSessionStore()
  const { isTurnstileEnabled } = usePublicAuthFeatureState()
  const router = useRouter();
  const t = useMessages(clientAuthForgotPasswordMessages);
  const tCommon = useMessages(clientAuthCommonMessages);
  const captcha = useRef<TurnstileInstance>(null);

  const form = useForm<ForgotPasswordSchema>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: session?.user?.email ?? "",
    },
  });

  useEffect(() => {
    if (session?.user?.email) {
      form.setValue('email', session?.user?.email);
    }
  }, [form,session?.user?.email]);

  const captchaToken = useWatch({ control: form.control, name: 'captchaToken' })

  const { execute: sendResetLink, hasSucceeded, isExecuting } = useAppAction({
    action: forgotPasswordAction,
    feedback: {
      loading: t.toastSending(),
      success: t.toastSent(),
    },
    onSettled: () => {
      form.setValue("captchaToken", "");
      captcha.current?.reset();
    },
  });

  const onSubmit = async (data: ForgotPasswordSchema) => {
    sendResetLink({
      ...data,
      email: data.email ?? session?.user?.email,
    });
  };

  if (hasSucceeded) {
    return (
      <AuthStatusCard
        title={t.checkEmailTitle()}
        description={t.checkEmailDescription()}
        actionLabel={tCommon.backToLogin()}
        onAction={() => router.push("/sign-in")}
      />
    );
  }

  return (
    <div className="container mx-auto px-4 flex flex-col items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            {session ? t.changePasswordTitle() : t.forgotPasswordTitle()}
          </CardTitle>
          <CardDescription>
            {t.description()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm form={form} email={session?.user?.email} captcha={captcha} onSubmit={onSubmit}
            isExecuting={isExecuting} isTurnstileEnabled={isTurnstileEnabled} captchaToken={captchaToken} />
        </CardContent>
      </Card>

      <div className="mt-4 w-full">
        {session ? (
          <Button
            type="button"
            variant="link"
            className="w-full"
            onClick={() => router.push("/settings")}
          >
            {t.backToSettings()}
          </Button>
        ) : (
          <Button
            type="button"
            variant="link"
            className="w-full"
            onClick={() => router.push("/sign-in")}
          >
            {tCommon.backToLogin()}
          </Button>
        )}
      </div>

    </div>
  );
}

function ForgotPasswordForm({ form, email, captcha, onSubmit, isExecuting, isTurnstileEnabled, captchaToken }: {
  form: UseFormReturn<ForgotPasswordSchema>;
  email: string | null | undefined;
  captcha: RefObject<TurnstileInstance | null>;
  onSubmit: (data: ForgotPasswordSchema) => Promise<void>;
  isExecuting: boolean;
  isTurnstileEnabled: boolean;
  captchaToken: string | undefined;
}) {
  const t = useMessages(clientAuthForgotPasswordMessages);
  const tCommon = useMessages(clientAuthCommonMessages);
  return (
    <Form {...form}>
      <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <FormField
          control={form.control}
          name="email"
          disabled={Boolean(email)}
          defaultValue={email || undefined}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm font-medium">{tCommon.emailLabel()}</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  className="w-full px-3 py-2"
                  placeholder={tCommon.emailPlaceholder()}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-col justify-center items-center">
          <Captcha
          ref={captcha}
            onSuccess={(token) => form.setValue('captchaToken', token)}
          onExpire={() => form.setValue('captchaToken', '')}
            validationError={form.formState.errors.captchaToken?.message}
          />

          <Button
            type="submit"
            className="mt-8 mb-2"
            disabled={isExecuting || Boolean(isTurnstileEnabled && !captchaToken)}
          >
            {t.sendInstructions()}
          </Button>
        </div>
      </form>
    </Form>
  );
}
