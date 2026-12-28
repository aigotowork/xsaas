
import { clientAuthForgotPasswordmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import ForgotPasswordClientComponent from "@xsaas/saas-client/features/auth/forgot-password/forgot-password.client.tsx";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthForgotPasswordmetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/forgot-password", locale, availableLocales: LOCALES }),
  };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordClientComponent />;
}
