import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Explain current directory rules without starting HTTP work on navigation. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Suspense } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { SeoCheckReportView } from "../_components/seo-check-report";
import { SeoWorkspaceLayout } from "../_layouts/seo-workspace-layout";

/** @aiPurpose Run pure rule checks over one authorized basis. @aiUsage HTTP checks are explicitly selected from the page directory; no report is persisted. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const report = await browserActionClient.getAdminSeoRules(undefined, { signal });
  const t = await getMessages({ locale: contextLocale, module: clientAdminSeoMessages });

  return (
    <AdminPage title={t.Checks.rulesTitle()} description={t.Checks.rulesDescription()} variant="workbench"
      breadcrumbs={[{ href: "/admin/seo", title: t.title() }, { title: t.checks() }]}>
      <SeoWorkspaceLayout resources={<Suspense fallback={null}><ExternalResourceShortcuts area="seo" /></Suspense>}>
        <div className="flex min-w-0 flex-col gap-4">
          <Link href="/admin/seo/pages">{t.Checks.choosePages()}</Link>
          <SeoCheckReportView report={report} />
        </div>
      </SeoWorkspaceLayout>
    </AdminPage>
  );
}
