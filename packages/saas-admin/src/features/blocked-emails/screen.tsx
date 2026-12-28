import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminUsersMessages, clientAdminBlockedEmailsMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Compose registration restrictions within the shared administration page. */

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ADMIN_BLOCKED_EMAILS_PATH, ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { BlockedEmailsTable } from "../_components/blocked-emails/blocked-emails-table";

/** @aiPurpose Present the registration blocklist. @aiUsage Render under the authorized admin layout. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {
  const [t, tUsers] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminBlockedEmailsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminUsersMessages }),
  ]);
  return (
    <AdminPage
      title={t.title()}
      description={t.description()}
      variant="list"
      breadcrumbs={[
        { href: ADMIN_USERS_PATH, title: tUsers.admin() },
        { href: ADMIN_BLOCKED_EMAILS_PATH, title: t.metaTitle() },
      ]}
    >
      <>
        <BlockedEmailsTable />
      </>
    </AdminPage>
  );
}
