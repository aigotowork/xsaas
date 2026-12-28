import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Read current global directory evidence for the SEO overview. */
import { Suspense } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { SeoOverview } from "./_components/seo-overview";
import { SeoWorkspaceLayout } from "./_layouts/seo-workspace-layout";

/** @aiPurpose Load actual counts after administrator authorization. @aiUsage SEO overview route; GET never starts HTTP checks. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const [{ basis, total, summary }, t] = await Promise.all([
    browserActionClient.getAdminSeoOverview(undefined, { signal }), getMessages({ locale: contextLocale, module: clientAdminSeoMessages }),
  ]);
  return <AdminPage title={t.title()} description={t.overviewHelp()} variant="workbench"
    breadcrumbs={[{ title: t.title() }]}>
    <SeoWorkspaceLayout resources={<Suspense fallback={null}><ExternalResourceShortcuts area="seo" /></Suspense>}>
      <SeoOverview basis={basis} total={total} summary={summary} />
    </SeoWorkspaceLayout>
  </AdminPage>;
}
