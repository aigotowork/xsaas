/** @aiPurpose Preserve live administrator admission for direct management SPA URLs. */
import "server-only";

import { requireAdminOrRedirectHome } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { AdminApp } from "./admin-app.tsx";

/** @aiPurpose Admit a live administrator to the management SPA. @aiUsage Use from the localized admin catchall; no role, service or business record is serialized into mount props. */
export async function AdminWorkspacePage({ params }: { params: Promise<{ locale: Locale }> }) {
  await requireAdminOrRedirectHome();
  const { locale } = await params;
  return <AdminApp locale={locale} />;
}
