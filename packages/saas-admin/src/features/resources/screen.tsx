import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Guard deployment resource data before rendering the administration directory. */

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";

import { ResourcesWorkspace } from "./resources-workspace";

/** @aiPurpose Load the deployment resource directory without exposing configuration secrets. @aiUsage Called by the selected Admin route loader with locale, URL state and a cancellation signal. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const [resources, t] = await Promise.all([
    browserActionClient.getAdminResources({ resolveStripeIdentity: true }, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminResourcesMessages }),
  ]);

  return (
    <AdminPage title={t.title()} description={t.description()} variant="list"
      breadcrumbs={[{ href: "/admin", title: t.admin() }, { title: t.title() }]}>
      <>
        <ResourcesWorkspace resources={resources} />
      </>
    </AdminPage>
  );
}
