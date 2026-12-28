
import { clientAuthVerifyEmailmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import VerifyEmailClientComponent from "@xsaas/saas-client/features/auth/verify-email/verify-email.client.tsx";
import { REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import { redirectAuthenticatedUser } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthVerifyEmailmetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/verify-email", locale, availableLocales: LOCALES }),
  };
}

export default async function VerifyEmailPage() {
  await redirectAuthenticatedUser({
    redirectPath: REDIRECT_AFTER_SIGN_IN,
    shouldRedirect: (session) => Boolean(session.user.emailVerified),
  });

  return <VerifyEmailClientComponent />;
}
