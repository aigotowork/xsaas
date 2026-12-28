
import { clientAuthTeamInvitemetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Metadata } from "next";
import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import TeamInviteClientComponent from "@xsaas/saas-client/features/auth/team-invite/team-invite.client.tsx";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildAlternates } from "@xsaas/saas-vinext/utils/i18n-metadata.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientAuthTeamInvitemetaMessages });

  return {
    title: t.title(),
    description: t.description(),
    alternates: buildAlternates({ pathname: "/team-invite", locale, availableLocales: LOCALES }),
  };
}

export default async function TeamInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  const session = await getCurrentSession();
  const token = (await searchParams)?.token;

  // If no token is provided, redirect to sign in
  if (!token) {
    return redirect({ href: "/sign-in", locale });
  }

  // If user is not logged in, redirect to sign in with return URL
  if (!session) {
    const returnUrl = `/team-invite?token=${token}`;
    return redirect({
      href: `/sign-in?redirect=${encodeURIComponent(returnUrl)}`,
      locale,
    });
  }

  return <TeamInviteClientComponent />;
}
