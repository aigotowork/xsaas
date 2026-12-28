
import { clientAuthSignUpmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import SignUpClientComponent from "@xsaas/saas-client/features/auth/sign-up/sign-up.client.tsx";
import { getSafeRedirectPath, redirectAuthenticatedUser } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthSignUpmetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/sign-up", locale, availableLocales: LOCALES }),
  };
}

const SignUpPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) => {
  const { redirect: redirectParam } = await searchParams;
  const redirectPath = getSafeRedirectPath({ value: redirectParam });

  await redirectAuthenticatedUser({ redirectPath });

  return <SignUpClientComponent redirectPath={redirectPath} />
}

export default SignUpPage;
