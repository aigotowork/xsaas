"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "react-router";
import { signInAction, signOutAction } from "@xsaas/app/generated/browser/identity.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { signInSchema, type SignInSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signin.schema.ts";
import { PASSWORD_MAX_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import { EMAIL_MAX_LENGTH } from "@xsaas/saas-server/contracts/policy.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";

export function SignInScreen() {
  const t = useMessages(clientExampleMessages);
  const locale = useLocale();
  const [search] = useSearchParams();
  const form = useForm<SignInSchema>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const signIn = useAppAction({ action: signInAction, feedback: { error: false }, onSuccess: () => {
    const requested = search.get("redirect");
    const target = new URL(requested?.startsWith("/") && !requested.startsWith("//") && !requested.includes("\\") ? requested : "/dashboard/reading-list", window.location.origin);
    const sameOrigin = target.origin === window.location.origin;
    const pathname = sameOrigin && (target.pathname === "/admin" || target.pathname.startsWith("/admin/") || target.pathname === "/dashboard" || target.pathname.startsWith("/dashboard/")) ? target.pathname : "/dashboard/reading-list";
    window.location.assign(localizedPathname({ pathname, locale }) + (sameOrigin && pathname === target.pathname ? target.search : ""));
  } });
  return <form method="post" className="mx-auto max-w-sm space-y-4" onSubmit={form.handleSubmit((input) => { signIn.execute(input); })}>
    <h1 className="text-2xl font-semibold">{t.signIn()}</h1>
    <label className="grid gap-1">{t.email()}<input className="rounded border bg-background p-2" type="email" autoComplete="username" required maxLength={EMAIL_MAX_LENGTH} {...form.register("email")} /></label>
    <label className="grid gap-1">{t.password()}<input className="rounded border bg-background p-2" type="password" autoComplete="current-password" required maxLength={PASSWORD_MAX_LENGTH} {...form.register("password")} /></label>
    {(signIn.result.serverError || Object.keys(form.formState.errors).length > 0) && <p role="alert">{signIn.result.serverError?.message || t.failed()}</p>}
    <Button type="submit" disabled={signIn.isExecuting}>{signIn.isExecuting ? t.signingIn() : t.signIn()}</Button>
  </form>;
}

export function SignOutButton() {
  const t = useMessages(clientExampleMessages);
  const locale = useLocale();
  const session = useSessionStore((state) => state.session);
  const signOut = useAppAction({ action: signOutAction, onSuccess: () => {
    useSessionStore.getState().clearSession({ reason: "sign-out" });
    window.location.replace(localizedPathname({ pathname: "/", locale }));
  } });
  return session ? <Button variant="outline" onClick={() => signOut.execute()} disabled={signOut.isExecuting}>{t.signOut()}</Button> : null;
}
