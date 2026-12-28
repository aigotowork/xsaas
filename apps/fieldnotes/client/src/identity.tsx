"use client";

import { Link, useNavigate, useSearchParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { clientFieldnotesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { signInSchema, type SignInSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signin.schema.ts";
import { signUpSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signup.schema.ts";
import { verifyEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/verify-email.schema.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";

export function SignInScreen({ defaultReturn }: { defaultReturn: "/workspace" | "/admin" }) {
  const t = useMessages(clientFieldnotesMessages);
  const locale = useLocale();
  const [search] = useSearchParams();
  const form = useForm<SignInSchema>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const signIn = useMutation({ mutationFn: (data: SignInSchema) => browserActionClient.signIn(data), onSuccess: () => {
    const target = selectReturn(search.get("redirect"), defaultReturn);
    window.location.assign(localizedPathname({ pathname: target.pathname, locale }) + target.search + target.hash);
  } });
  return <form method="post" className="mx-auto max-w-sm space-y-4 p-6" onSubmit={form.handleSubmit((input) => signIn.mutate(input))}>
    <h1 className="text-2xl font-semibold">{t.signIn()}</h1>
    <label className="grid gap-1">{t.email()}<input className="rounded border p-2" type="email" autoComplete="username" required {...form.register("email")} /></label>
    <label className="grid gap-1">{t.password()}<input className="rounded border p-2" type="password" autoComplete="current-password" required {...form.register("password")} /></label>
    {(signIn.isError || Object.keys(form.formState.errors).length > 0) && <p role="alert">{t.failed()}</p>}
    <Button type="submit" disabled={signIn.isPending}>{signIn.isPending ? t.signingIn() : t.signIn()}</Button>
    <Link className="block underline" to="/sign-up">{t.signUp()}</Link>
  </form>;
}

export function SignUpScreen() {
  const t = useMessages(clientFieldnotesMessages);
  const navigate = useNavigate();
  const form = useForm<SignUpForm>({ resolver: zodResolver(signUpFormSchema), defaultValues: { firstName: "", lastName: "", email: "", password: "", confirmPassword: "" } });
  const register = useMutation({
    mutationFn: (input: SignUpForm) => browserActionClient.signUp(signUpSchema.parse(input)),
    onSuccess: () => { void navigate("/verify-email"); },
  });
  return <form method="post" className="mx-auto max-w-sm space-y-4 p-6" onSubmit={form.handleSubmit((input) => register.mutate(input))}>
    <h1 className="text-2xl font-semibold">{t.signUp()}</h1>
    <label className="grid gap-1">{t.firstName()}<input className="rounded border p-2" autoComplete="given-name" required {...form.register("firstName")} /></label>
    <label className="grid gap-1">{t.lastName()}<input className="rounded border p-2" autoComplete="family-name" required {...form.register("lastName")} /></label>
    <label className="grid gap-1">{t.email()}<input className="rounded border p-2" type="email" autoComplete="email" required {...form.register("email")} /></label>
    <label className="grid gap-1">{t.password()}<input className="rounded border p-2" type="password" autoComplete="new-password" required {...form.register("password")} /></label>
    <label className="grid gap-1">{t.confirmPassword()}<input className="rounded border p-2" type="password" autoComplete="new-password" required {...form.register("confirmPassword")} /></label>
    {(register.isError || Object.keys(form.formState.errors).length > 0) && <p role="alert">{t.failed()}</p>}
    <Button type="submit" disabled={register.isPending}>{t.signUp()}</Button>
  </form>;
}

export function VerifyEmailScreen() {
  const t = useMessages(clientFieldnotesMessages);
  const locale = useLocale();
  const [search] = useSearchParams();
  const token = verifyEmailSchema.safeParse({ token: search.get("token") });
  const verify = useMutation({
    mutationFn: (input: { token: string }) => browserActionClient.verifyEmail(input),
    onSuccess: () => { window.location.replace(localizedPathname({ pathname: "/workspace", locale })); },
  });
  return <main className="mx-auto max-w-sm space-y-4 p-6">
    <h1 className="text-2xl font-semibold">{t.verifyEmail()}</h1>
    {token.success ? <Button onClick={() => verify.mutate(token.data)} disabled={verify.isPending}>{t.verifyEmail()}</Button>
      : search.has("token") ? <p role="alert">{t.invalidVerification()}</p> : <p>{t.checkEmail()}</p>}
    {verify.isError && <p role="alert">{t.invalidVerification()}</p>}
    <Link className="block underline" to="/sign-in">{t.signIn()}</Link>
  </main>;
}

export function SignOutButton() {
  const t = useMessages(clientFieldnotesMessages);
  const locale = useLocale();
  const signOut = useMutation({ mutationFn: () => browserActionClient.signOut(), onSuccess: () => {
    useSessionStore.getState().clearSession({ reason: "sign-out" });
    window.location.replace(localizedPathname({ pathname: "/sign-in", locale }));
  } });
  return <Button variant="outline" onClick={() => signOut.mutate()} disabled={signOut.isPending}>{t.signOut()}</Button>;
}

const signUpFormSchema = signUpSchema.extend({ confirmPassword: signUpSchema.shape.password }).refine(
  (input) => input.password === input.confirmPassword, { path: ["confirmPassword"] },
);
type SignUpForm = z.output<typeof signUpFormSchema>;

function selectReturn(requested: string | null, defaultReturn: string): URL {
  const origin = window.location.origin;
  const fallback = new URL(defaultReturn, origin);
  if (!requested?.startsWith("/") || requested.startsWith("//") || requested.includes("\\")) {
    return fallback;
  }
  const target = new URL(requested, origin);
  return target.origin === origin && (target.pathname === "/admin" || target.pathname === "/workspace" || target.pathname.startsWith("/workspace/"))
    ? target : fallback;
}
