import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ADMIN_TEAMS_PATH } from "@xsaas/app/config/constants.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { TeamsTable } from "../_components/teams/teams-table";

/** @aiPurpose Render load screen within its owning administration task. @aiUsage Called by the selected Admin route loader with locale, URL state and a cancellation signal. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {
  const t = await getMessages({ locale: contextLocale, module: clientAdminTeamsMessages });
  return (
    <AdminPage
      variant="list"
      title={t.title()}
      description={t.description()}
      breadcrumbs={[
        { href: "/admin", title: t.breadcrumbAdmin() },
        { href: ADMIN_TEAMS_PATH, title: t.breadcrumbTeams() },
      ]}
    >
      <><TeamsTable /></>
    </AdminPage>
  );
}
