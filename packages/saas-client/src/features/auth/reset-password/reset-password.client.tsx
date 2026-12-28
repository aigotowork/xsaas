"use client";
import { clientAuthResetPasswordMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { AuthStatusCard } from "@xsaas/saas-client/features/auth/_components/auth-status-card.tsx";
import { useSearchParams } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { resetPasswordAction } from "@xsaas/app/generated/browser/authentication.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { resetPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";
import type { ResetPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";
import { useEffect } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Submit a replacement password using the URL reset token.
 * @aiUsage Mount at the native reset route with validation and navigation providers. */
export default function ResetPasswordClientComponent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const t = useMessages(clientAuthResetPasswordMessages);

  const form = useForm<ResetPasswordSchema>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: token || "",
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    if (token) {
      form.setValue("token", token);
    }
  }, [token]);

  const { execute: resetPassword, hasSucceeded, isExecuting } = useAppAction({
    action: resetPasswordAction,
    feedback: {
      loading: t.toastResetting(),
      success: t.toastResetSuccess(),
    },
  });

  const onSubmit = async (data: ResetPasswordSchema) => {
    resetPassword(data);
  };

  if (hasSucceeded) {
    return (
      <AuthStatusCard
        title={t.successTitle()}
        description={t.successDescription()}
        actionLabel={t.goToLogin()}
        onAction={() => router.push("/sign-in")}
      />
    );
  }

  return (
    <div className="container mx-auto px-4 flex items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.title()}</CardTitle>
          <CardDescription>
            {t.description()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.newPasswordLabel()}</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.confirmPasswordLabel()}</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={isExecuting}>
                {t.submit()}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
