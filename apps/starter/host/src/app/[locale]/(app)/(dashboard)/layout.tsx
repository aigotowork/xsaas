/** @aiPurpose Preserve dashboard entry admission while the product SPA owns its chrome and business data. */
import type { ReactNode } from "react";
import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** @aiPurpose Gate dashboard URLs with the existing anonymous redirect. @aiUsage Wrap the dashboard catchall; never serialize session/business records into the SPA. */
export default async function DashboardLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: Locale }> }) {
  const session = await getCurrentSession();
  if (!session) {
    const { locale } = await params;
    return redirect({ href: "/", locale });
  }
  return children;
}
