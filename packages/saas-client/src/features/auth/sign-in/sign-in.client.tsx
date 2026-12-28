"use client";
import { clientAuthCommonMessages, clientAuthEmailVerificationDialogMessages, clientAuthSignInMessages, clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { type SignInSchema, signInSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signin.schema.ts";

import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { SeparatorWithText } from "@xsaas/saas-client/features/auth/_components/separator-with-text.tsx";

import { useIsClient } from "usehooks-ts";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import SSOButtons from "@xsaas/saas-client/features/auth/_components/sso-buttons.tsx";
import { signInAction } from "@xsaas/app/generated/browser/identity.ts";
import { PasskeyAuthenticationButton } from "@xsaas/saas-client/features/auth/sign-in/passkey-button.tsx";
import { useNavigateAfterAuth } from "@xsaas/saas-client/hooks/use-navigate-after-auth.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

interface SignInClientProps {
  redirectPath: string;
  documentOrigin?: string;
}

/** @aiPurpose Authenticate with password, passkey or an enabled identity provider.
 * @aiUsage Supply the permitted redirectPath under the authentication providers. */
export default function SignInPage({ redirectPath, documentOrigin }: SignInClientProps) {
  const isClient = useIsClient();
  const t = useMessages(clientAuthSignInMessages);
  const tPage = useMessages(clientCommonMessages);
  const tVerification = useMessages(clientAuthEmailVerificationDialogMessages);

  return (
    <div className="min-h-[90vh] flex flex-col items-center px-4 justify-center bg-background my-6 md:my-10">
      <div className="w-full max-w-md space-y-8 p-6 md:p-10 bg-card rounded-xl shadow-lg border border-border">
        <div className="text-center">
          <h1 className="mt-2 text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            {t.heading()}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {t.noAccountPrompt()}{" "}
            <Link
              href={`/sign-up?redirect=${encodeURIComponent(redirectPath)}`}
              prefetch={false}
              className="font-medium text-primary hover:text-primary/90 underline"
            >
              {t.createAccountLink()}
            </Link>
          </p>
        </div>

        {isClient ? <SignInControls redirectPath={redirectPath} documentOrigin={documentOrigin} /> : (
          <p role="status" className="text-sm text-muted-foreground">{tPage.navigationLoading()}</p>
        )}
      </div>

      <div className="mt-6 grid gap-3 text-center text-sm">
        <p className="text-center text-sm text-muted-foreground">
          <Link
            href="/forgot-password"
            prefetch={false}
            className="font-medium text-primary hover:text-primary/90"
          >
            {t.forgotPassword()}
          </Link>
        </p>
        <Link href="/verify-email" prefetch={false} className="font-medium text-primary hover:text-primary/90">
          {tVerification.title()}
        </Link>
      </div>
    </div>
  );
}

// The form must not have a native target while its React submit handler is unavailable.
function SignInControls({ redirectPath, documentOrigin }: SignInClientProps) {
  const navigateAfterAuth = useNavigateAfterAuth();
  const t = useMessages(clientAuthSignInMessages);
  const tCommon = useMessages(clientAuthCommonMessages);

  const form = useForm<SignInSchema>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const { execute: signIn, isExecuting: isSigningIn } = useAppAction({
    action: signInAction,
    feedback: {
      loading: t.toastSigningIn(),
      success: t.toastSignInSuccess(),
      error: tCommon.genericError(),
    },
    onSuccess: ({ data }) => {
      navigateAfterAuth({ redirectPath, documentOrigin, preferredLocale: data?.preferredLocale });
    },
  });

  const onSubmit = (data: SignInSchema) => {
    signIn(data);
  };

  return (
    <>
      <div className="space-y-4">
        <SSOButtons isSignIn />

        <PasskeyAuthenticationButton redirectPath={redirectPath} documentOrigin={documentOrigin} />
      </div>

      <SeparatorWithText>
        <span className="uppercase text-muted-foreground">{tCommon.or()}</span>
      </SeparatorWithText>

      <Form {...form}>
        <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-6">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tCommon.emailLabel()}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={tCommon.emailPlaceholder()}
                    type="email"
                    className="w-full px-3 py-2"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
                <FormDescription className="sr-only">{tCommon.emailDescription()}</FormDescription>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tCommon.passwordPlaceholder()}</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    placeholder={tCommon.passwordPlaceholder()}
                    className="w-full px-3 py-2"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
                <FormDescription className="sr-only">{tCommon.passwordDescription()}</FormDescription>
              </FormItem>
            )}
          />

          <Button
            type="submit"
            className="w-full flex justify-center py-2.5"
            disabled={isSigningIn}
          >
            {isSigningIn ? t.signingIn() : t.signInWithPassword()}
          </Button>
        </form>
      </Form>
    </>
  );
}
