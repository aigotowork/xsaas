/** @aiPurpose Compose the collection list with client links, shallow query state and existing paginated data. */
"use client";
import { clientAdminCmsLabelsMessages, clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect } from "react";
import { Link, useLoaderData, useOutletContext } from "react-router";
import { useWorkspaceSearchParams } from "./query-adapter";
import { Button, Space } from "antd";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { getCmsCollectionNavigationKey } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { Link as SiteLink } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { CmsEntriesTable } from "../_components/cms-entries-table";
import type { loadCollectionContext } from "./workspace";

/** @aiPurpose Combine configured collection labels, filters and scoped create links. @aiUsage Render the index route inside the collection router; query-backed rows remain bounded server reads. */
export function CmsCollectionListScreen() {
  const { collection } = useOutletContext<{ collection: CollectionsUnion }>();
  const { navigationEntrySlugs } = useLoaderData<typeof loadCollectionContext>();
  const query = useWorkspaceSearchParams();
  const t = useMessages(clientAdminCmsMessages);
  const labels = useMessages(clientAdminCmsLabelsMessages);
  const definition = cmsConfig.collections[collection];
  const title = localizedCmsLabel({ label: definition.labels.plural, translate: labels.format });
  const singular = localizedCmsLabel({ label: definition.labels.singular, translate: labels.format });
  const navigationKey = getCmsCollectionNavigationKey(collection);
  const search = query.toString();
  const returnTo = `/admin/cms/${collection}${search ? `?${search}` : ""}`;
  useEffect(() => { document.title = t.adminTitle( { title }); }, [t.format, title]);

  return <AdminPage title={title} description={t.manageCollection( { name: title.toLowerCase() })}
    extra={<Space wrap>
      {navigationKey && <SiteLink href={`/admin/cms/navigation/${navigationKey}`}><Button>{t.manageNavigation( { name: localizedCmsLabel({ label: cmsConfig.navigations[navigationKey].label, translate: labels.format }) })}</Button></SiteLink>}
      <Link data-cms-workspace-link to={`/admin/cms/${collection}/new?${new URLSearchParams({ returnTo })}`}><Button type="primary">{t.createItem( { name: singular })}</Button></Link>
    </Space>}>
    <CmsEntriesTable collection={collection} navigationEntrySlugs={navigationEntrySlugs} />
  </AdminPage>;
}
