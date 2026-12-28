import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsLabelsMessages, clientAdminCmsMessages, clientAdminCmsToolsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose the navigation workbench from fresh server data and URL entry context. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";

import { cmsConfig, cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { CmsNavigationManager } from "./_components/cms-navigation-manager";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";

/** @aiPurpose Keep authorization, configuration and fresh reads on the server. @aiUsage entryId links locate the relevant node in the client workbench. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const { siteKey } = params;
  const query = searchParams;
  const [t, cmsT, labelsT] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsToolsNavigationMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsLabelsMessages }),
  ]);
  const navigationKey = cmsNavigationKeys.find((key) => key === siteKey);
  if (!navigationKey) {
    notFound();
  }
  const navigation = cmsConfig.navigations[navigationKey];

  const collectionConfig = cmsConfig.collections[navigation.collectionSlug as keyof typeof cmsConfig.collections];
  const navigationLabel = localizedCmsLabel({ label: navigation.label, translate: labelsT.format });
  const collectionLabelSingular = localizedCmsLabel({
    label: collectionConfig.labels.singular,
    translate: labelsT.format,
  });
  const { initialTree, entries, entryLocalesByEntryId } = await browserActionClient.getAdminCmsNavigation({ navigationKey }, { signal });

  return (
    <AdminPage title={navigationLabel} variant="workbench"
      description={navigation.description
        ? localizedCmsLabel({ label: navigation.description, translate: labelsT.format })
        : t.description( { label: navigationLabel })}
      breadcrumbs={[{ title: cmsT.homeTitle(), href: "/admin/cms" }, { title: navigationLabel }]}>
      <CmsNavigationManager
        entries={entries}
        initialTree={initialTree}
        entryLocalesByEntryId={entryLocalesByEntryId}
        navigationKey={navigationKey}
        navigationLabel={navigationLabel}
        basePath={navigation.basePath}
        collectionLabelSingular={collectionLabelSingular}
        initialEntryId={typeof query.entryId === "string" ? query.entryId : undefined}
      />
    </AdminPage>
  );
}
