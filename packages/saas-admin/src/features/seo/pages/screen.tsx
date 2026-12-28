import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Parse URL state before reading the authorized native SEO directory. */
import { Suspense } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { parseAdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoQueryError } from "../_components/seo-common";
import { SeoDirectory } from "../_components/seo-directory";
import { SeoWorkspaceLayout } from "../_layouts/seo-workspace-layout";

/** @aiPurpose Supply one real list or path-group window to the interaction island. @aiUsage URL-addressable directory; no client-side full-directory copy. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const parsed = parseAdminSeoQuery(searchParams);
  const t = await getMessages({ locale: contextLocale, module: clientAdminSeoMessages });
  if (!parsed.success) {
    return <AdminPage title={t.pages()} breadcrumbs={[{ href: "/admin/seo", title: t.title() }, { title: t.pages() }]}>
      <SeoQueryError />
    </AdminPage>;
  }
  const data = await browserActionClient.getAdminSeoDirectory({ query: parsed.data }, { signal });
  return <AdminPage title={t.pages()} breadcrumbs={[{ href: "/admin/seo", title: t.title() }, { title: t.pages() }]}>
    <SeoWorkspaceLayout resources={<Suspense fallback={null}><ExternalResourceShortcuts area="seo" /></Suspense>}>
      <SeoDirectory key={JSON.stringify([parsed.data, data.inventory?.basis, data.tree?.basis])} query={parsed.data} {...data} />
    </SeoWorkspaceLayout>
  </AdminPage>;
}
