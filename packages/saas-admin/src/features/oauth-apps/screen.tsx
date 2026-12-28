import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminOAuthAppsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose the OAuth registry under the shared administration page. */
import { getMessages } from "@xsaas/i18n/translator.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ADMIN_OAUTH_APPS_PATH } from "@xsaas/app/config/constants.ts";
import { OAuthAppsTable } from "../_components/oauth-apps/oauth-apps-table";

/** @aiPurpose Explain OAuth identity sources and render the paginated registry. @aiUsage Render inside the authenticated admin shell. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {
  const t = await getMessages({ locale: contextLocale, module: clientAdminOAuthAppsMessages });

  return (
    <AdminPage
      title={t.title()}
      breadcrumbs={[{ href: "/admin", title: t.breadcrumbAdmin() }, { href: ADMIN_OAUTH_APPS_PATH, title: t.breadcrumbOAuthApps() }]}
      variant="list"
    >
      <><OAuthAppsTable /></>
    </AdminPage>
  );
}
