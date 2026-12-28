import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getCurrentSession } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { FieldnotesAdminMount } from "../../_components/mount.tsx";

export default async function FieldnotesAdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isEnabledLocale(locale)) {
    notFound();
  }
  const session = await getCurrentSession();
  if (!session) {
    return redirect({ href: "/sign-in?redirect=%2Fadmin", locale });
  }
  if (session.kind !== "cookie" || !await createApplicationAdminIdentity().isLiveAdmin({ userId: session.userId })) {
    return redirect({ href: "/", locale });
  }
  return <FieldnotesAdminMount locale={locale} messages={await loadCatalog(locale)} />;
}
