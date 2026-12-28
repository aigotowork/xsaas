
import { clientAuthResetPasswordMessages, clientErrorsMessages, type ClientAuthResetPasswordMessages, type ClientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Demonstrate password reset with a React Server Component and native form submission. */
// 对照示例：并非所有页面都需要 "use client"；这里仍是 React 页面，使用浏览器原生表单提交和 Server Action。
// 只有需要在浏览器执行 React 状态、hooks 或事件处理的部分，才需要放在 Client Component 边界内。
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { resetPasswordAction } from "@xsaas/app/generated/actions/authentication.ts";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getPathname, redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { resetPasswordInputSchema, resetPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** @aiPurpose Render a working reset form without browser-side React state or event handlers.
 * @aiUsage Open /reset-password/server?token=... with a valid reset token; submissions use the shared generated Action. */
export default async function ServerResetPasswordPage({ params, searchParams }: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ token?: string; status?: string; error?: string }>;
}) {
  const [{ locale }, { token, status, error }] = await Promise.all([params, searchParams]);
  const succeeded = status === "success";

  if (!succeeded && !resetPasswordInputSchema.shape.token.safeParse(token).success) {
    notFound();
  }

  const [t, tErrors] = await Promise.all([
    getMessages({ locale, module: clientAuthResetPasswordMessages }),
    getMessages({ locale, module: clientErrorsMessages }),
  ]);

  async function submit(formData: FormData): Promise<void> {
    "use server";

    const parsed = resetPasswordSchema.safeParse({
      token: formData.get("token"),
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
    });
    let failure = "input";
    if (parsed.success) {
      const result = await resetPasswordAction(parsed.data);
      if (result?.data?.success) {
        redirect({ href: "/reset-password/server?status=success", locale });
      }
      const code = result?.serverError?.code;
      failure = resetFailure(code);
    }

    const query = new URLSearchParams({ token: token ?? "", error: failure });
    redirect({ href: `/reset-password/server?${query}`, locale });
  }

  const errorMessage = resetErrorMessage({ error, messages: t, errors: tErrors });

  return (
    <div className="container mx-auto flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.format(succeeded ? "successTitle" : "title")}</CardTitle>
          <CardDescription>{t.format(succeeded ? "successDescription" : "description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {succeeded ? (
            <a href={getPathname({ href: "/sign-in", locale })} className={buttonVariants({ className: "w-full" })}>
              {t.goToLogin()}
            </a>
          ) : (
            <form action={submit} className="flex flex-col gap-4">
              <input type="hidden" name="token" value={token} />
              <div className="flex flex-col gap-2">
                <label htmlFor="password" className="text-sm font-medium">{t.newPasswordLabel()}</label>
                <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="confirmPassword" className="text-sm font-medium">{t.confirmPasswordLabel()}</label>
                <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required maxLength={PASSWORD_MAX_LENGTH} />
              </div>
              {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
              <button type="submit" className={buttonVariants({ className: "w-full" })}>{t.submit()}</button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function resetFailure(code: string | undefined): string {
  switch (code) {
    case "RATE_LIMITED": return "rate-limit";
    case "NOT_FOUND": return "invalid-token";
    case "PRECONDITION_FAILED": return "expired-token";
    default: return "reset";
  }
}

function resetErrorMessage({ error, messages: t, errors }: { error: string | undefined; messages: ClientAuthResetPasswordMessages; errors: ClientErrorsMessages }) {
  switch (error) {
    case "input": return errors.invalidInput();
    case "rate-limit": return errors.tooManyRequests();
    case "invalid-token": return t.errorInvalidToken();
    case "expired-token": return t.errorTokenExpired();
    case "reset": return errors.unexpected();
    default: return null;
  }
}
