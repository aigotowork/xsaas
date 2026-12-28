"use client";
import { clientAuthCommonMessages, clientAuthSignUpMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { signUpAction } from "@xsaas/app/generated/browser/identity.ts";
import { type SignUpSchema, signUpSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signup.schema.ts";

import { Form, FormControl, FormField, FormItem, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { SeparatorWithText } from "@xsaas/saas-client/features/auth/_components/separator-with-text.tsx";
import { Captcha } from "@xsaas/saas-client/features/shared/verification/captcha.tsx";

import { useForm, useWatch } from "react-hook-form";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import SSOButtons from "@xsaas/saas-client/features/auth/_components/sso-buttons.tsx";
import { usePublicAuthFeatureState } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useNavigateAfterAuth } from "@xsaas/saas-client/hooks/use-navigate-after-auth.ts";
import { useRef } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";

interface SignUpClientProps {
  redirectPath: string;
}

const SignUpPage = ({ redirectPath }: SignUpClientProps) => {
  const { isTurnstileEnabled } = usePublicAuthFeatureState();
  const navigateAfterAuth = useNavigateAfterAuth();
  const t = useMessages(clientAuthSignUpMessages);
  const tCommon = useMessages(clientAuthCommonMessages);
  const captcha = useRef<TurnstileInstance>(null);

  const { execute: signUp, isExecuting } = useAppAction({
    action: signUpAction,
    feedback: {
      loading: t.toastCreatingAccount(),
      success: t.toastAccountCreated(),
    },
    onSettled: () => {
      form.setValue("captchaToken", "");
      captcha.current?.reset();
    },
    onSuccess: ({ data }) => {
      const query = new URLSearchParams({ email: form.getValues("email") });
      navigateAfterAuth({ redirectPath: `/verify-email?${query}`, preferredLocale: data?.preferredLocale });
    }
  })

  const form = useForm<SignUpSchema>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      email: "",
      firstName: "",
      lastName: "",
      password: "",
    },
  });

  const captchaToken = useWatch({ control: form.control, name: 'captchaToken' });

  const onSubmit = async (data: SignUpSchema) => {
    signUp(data)
  }

  return (
    <div className="min-h-[90vh] flex items-center px-4 justify-center bg-background my-6 md:my-10">
      <div className="w-full max-w-md space-y-8 p-6 md:p-10 bg-card rounded-xl shadow-lg border border-border">
        <div className="text-center">
          <h2 className="mt-6 text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            {t.heading()}
          </h2>
          <p className="mt-2 text-muted-foreground">
            {t.hasAccountPrompt()}{" "}
            <Link
              href={`/sign-in?redirect=${encodeURIComponent(redirectPath)}`}
              prefetch={false}
              className="font-medium text-primary hover:text-primary/90 underline"
            >
              {t.signInLink()}
            </Link>
          </p>
        </div>

        <div className="space-y-4">
          <SSOButtons />

        </div>

        <SeparatorWithText>
          <span className="uppercase text-muted-foreground">{tCommon.or()}</span>
        </SeparatorWithText>

        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder={tCommon.emailPlaceholder()}
                      className="w-full px-3 py-2"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      placeholder={t.firstNamePlaceholder()}
                      className="w-full px-3 py-2"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      placeholder={t.lastNamePlaceholder()}
                      className="w-full px-3 py-2"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder={tCommon.passwordPlaceholder()}
                      className="w-full px-3 py-2"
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
                data-analytics-cta="sign_up"
                data-analytics-placement="hero"
                className="w-full flex justify-center py-2.5 mt-8"
                disabled={isExecuting || Boolean(isTurnstileEnabled && !captchaToken)}
              >
                {t.createAccountWithPassword()}
              </Button>
            </div>
          </form>
        </Form>

        <div className="mt-6">
          <p className="text-xs text-center text-muted-foreground">
            {t.agreementPrefix()}{" "}
            <Link
              href="/terms"
              prefetch={false}
              className="font-medium text-primary hover:text-primary/90 underline"
            >
              {t.termsOfService()}
            </Link>{" "}
            {t.and()}{" "}
            <Link
              href="/privacy"
              prefetch={false}
              className="font-medium text-primary hover:text-primary/90 underline"
            >
              {t.privacyPolicy()}
            </Link>
          </p>
        </div>
      </div>


    </div>
  );
};

/** @aiPurpose Register an account with canonical validation and verification feedback.
 * @aiUsage Supply the permitted redirectPath under the authentication providers. */
export default SignUpPage;
