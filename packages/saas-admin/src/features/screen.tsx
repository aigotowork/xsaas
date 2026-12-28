import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose the customer identity collection beneath the shared administration page. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { UsersTable } from "./_components/users/users-table";

/** @aiPurpose Locate users and enter account handling. @aiUsage The table owns URL filters and server pagination. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {
  const t = await getMessages({ locale: contextLocale, module: clientAdminUsersMessages });
  return (
      <>
        <AdminPage title={t.title()} description={t.metadataDescription()} variant="list" breadcrumbs={[{ title: t.admin(), href: "/admin" }, { title: t.title() }]}>
          <UsersTable />
        </AdminPage>
      </>
  );
}
