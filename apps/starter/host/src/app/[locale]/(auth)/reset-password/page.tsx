
import { clientAuthResetPasswordmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMessages } from "@xsaas/i18n/translator.ts";
import ResetPasswordClientComponent from "@xsaas/saas-client/features/auth/reset-password/reset-password.client.tsx";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";
import { resetPasswordInputSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthResetPasswordmetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/reset-password", locale, availableLocales: LOCALES }),
  };
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const token = (await searchParams).token;

  if (!resetPasswordInputSchema.shape.token.safeParse(token).success) {
    return notFound();
  }

  return <ResetPasswordClientComponent />;
}
