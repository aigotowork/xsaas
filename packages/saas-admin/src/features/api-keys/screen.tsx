import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminShellMessages, clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import type { AdminCustomerApiKeyWorkspace } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { CustomerKeyWorkbench } from "./_components/customer-key-workbench";

/** @aiPurpose Load the filtered customer credential workbench through cookie HTTP. @aiUsage Called by the selected Admin route loader with locale, URL state and a cancellation signal. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const parsed = adminCustomerApiKeyQuerySchema.safeParse(searchParams);
  const query = parsed.success ? parsed.data : adminCustomerApiKeyQuerySchema.parse({});
  const [t, shell] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCustomerApiKeysMessages }), getMessages({ locale: contextLocale, module: clientAdminShellMessages }),
  ]);
  let workspace: AdminCustomerApiKeyWorkspace | null = null;
  if (parsed.success) {
    try {
      workspace = await browserActionClient.getAdminCustomerApiKeys(query, { signal });
    } catch (error) {
      rethrowAdminAdmission(error);
    }
  }
  return <AdminPage title={t.title()} description={t.description()} variant="workbench"
    breadcrumbs={[{ href: "/admin", title: shell.admin() }, { title: t.title() }]}>
    <CustomerKeyWorkbench query={query} workspace={workspace} invalid={!parsed.success} />
  </AdminPage>;
}
