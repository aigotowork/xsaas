
import { clientAuthSignInmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getStandaloneAdminOrigin } from "@xsaas/app/config/auth-origins.ts";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import SignInClientPage from "@xsaas/saas-client/features/auth/sign-in/sign-in.client.tsx";
import { getSafeRedirectPath, redirectAuthenticatedUser } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthSignInmetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/sign-in", locale, availableLocales: LOCALES }),
  };
}

const SignInPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; standalone?: string }>;
}) => {
  const { redirect: redirectParam, standalone } = await searchParams;
  const redirectPath = getSafeRedirectPath({ value: redirectParam });

  const { pathname } = splitLocalePrefix(redirectPath.split(/[?#]/, 1)[0]);
  const documentOrigin = standalone === "admin" && (pathname === "/admin" || pathname.startsWith("/admin/"))
    ? getStandaloneAdminOrigin((await headers()).get("host"))
    : undefined;
  await redirectAuthenticatedUser({ redirectPath, documentOrigin });

  return (
    <SignInClientPage redirectPath={redirectPath} documentOrigin={documentOrigin} />
  )
}

export default SignInPage;
