import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Resolve stable source identities without substituting a matching URL. */
import { Suspense } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { adminSeoCandidateQuerySchema, adminSeoReturnHref } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoQueryError } from "../../_components/seo-common";
import { SeoPageDetail } from "../../_components/seo-page-detail";
import { SeoWorkspaceLayout } from "../../_layouts/seo-workspace-layout";

/** @aiPurpose Preserve the requested candidate through source failures and missing records. @aiUsage Four-field candidate deep link. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = searchParams;
  const parsed = adminSeoCandidateQuerySchema.safeParse(query);
  const t = await getMessages({ locale: contextLocale, module: clientAdminSeoMessages });
  if (!parsed.success) {
    return <AdminPage title={t.detail()} variant="detail" breadcrumbs={[
      { href: "/admin/seo", title: t.title() }, { href: "/admin/seo/pages", title: t.pages() }, { title: t.detail() },
    ]}><SeoQueryError /></AdminPage>;
  }
  const { contentLocale, ...source } = parsed.data;
  const candidate = { source, contentLocale };
  const data = await browserActionClient.getAdminSeoPage({ candidate }, { signal });
  const back = adminSeoReturnHref({ value: query.return, omitted: query.returnOmitted });
  const title = data.row?.page.title || t.detail();
  return <AdminPage title={title} variant="detail" breadcrumbs={[
    { href: "/admin/seo", title: t.title() }, { href: back.href, title: t.pages() }, { title },
  ]} extra={<Link href={back.href}>{t.back()}</Link>}>
    <SeoWorkspaceLayout resources={<Suspense fallback={null}><ExternalResourceShortcuts area="seo" /></Suspense>}>
      <SeoPageDetail {...data} candidate={candidate} back={back} />
    </SeoWorkspaceLayout>
  </AdminPage>;
}
