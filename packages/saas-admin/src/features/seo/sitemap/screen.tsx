import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compare current core expectations with explicitly requested public sitemap evidence. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Suspense } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";

import { SeoSitemapWorkspace } from "./_components/sitemap-workspace";
import { SeoWorkspaceLayout } from "../_layouts/seo-workspace-layout";

/** @aiPurpose Read lightweight expectations only. @aiUsage App Router sitemap workbench; actual XML is fetched solely by its check button. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const view = await browserActionClient.getAdminSeoSitemap(undefined, { signal });
  const t = await getMessages({ locale: contextLocale, module: clientAdminSeoMessages });
  return (
    <AdminPage title={t.Checks.xmlTitle()} variant="workbench"
      breadcrumbs={[{ href: "/admin/seo", title: t.title() }, { title: t.sitemap() }]}>
      <SeoWorkspaceLayout resources={<Suspense fallback={null}><ExternalResourceShortcuts area="seo" /></Suspense>}>
        <SeoSitemapWorkspace {...view} />
      </SeoWorkspaceLayout>
    </AdminPage>
  );
}
