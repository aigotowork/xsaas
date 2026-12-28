import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsMessages, clientAdminCmsToolsMediaMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Compose the media library and storage resources within the administration page. */
import { Suspense } from "react";
import { Card, Skeleton } from "antd";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { MediaListTable } from "./_components/media-list-table";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";

/** @aiPurpose Compose storage shortcuts and the paginated media block. @aiUsage Accept URL page state without making the route a client component. */
export async function loadScreen({ searchParams, locale: contextLocale }: AdminScreenInput) {
  const { page: pageParam } = searchParams;
  const [t, cmsT] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsToolsMediaMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }),
  ]);
  const page = getValidPageNumber({ value: pageParam }) ?? 1;

  return (
    <AdminPage title={t.title()} description={t.description()} variant="list"
      breadcrumbs={[{ title: cmsT.homeTitle(), href: "/admin/cms" }, { title: t.title() }]}>
      <Suspense fallback={null}><ExternalResourceShortcuts area="storage" /></Suspense>
      <Card title={t.uploadedMedia()}>
        <p>{t.uploadedDescription()}</p>
        <Suspense fallback={<Skeleton active paragraph={{ rows: 4 }} />}>
          <MediaListTable page={page} />
        </Suspense>
      </Card>
    </AdminPage>
  );
}

