/** @aiPurpose Preserve a real session gate for direct product workspace URLs and refreshes. */
import "server-only";

import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { redirectToSignIn } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { ProductApp } from "./product-app.tsx";

/** @aiPurpose Admit a signed-in browser to the product SPA. @aiUsage Reuse from the dashboard, settings and notification catchalls; per-operation HTTP authorization remains authoritative. */
export async function ProductWorkspacePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const session = await getCurrentSession();
  if (!session) {
    return redirectToSignIn();
  }
  const { locale } = await params;
  return <ProductApp locale={locale} />;
}
