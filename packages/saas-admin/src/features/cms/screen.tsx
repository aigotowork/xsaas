import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsLabelsMessages, clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Compose the CMS collection and management entry points from configuration. */
import { Card, Empty } from "antd";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { getCmsNavigations } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";

/** @aiPurpose Open configured content collections and CMS tools. @aiUsage Render behind the CMS capability and admin guards. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {

  const [t, labelsT] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsLabelsMessages }),
  ]);
  const collections = Object.entries(cmsConfig.collections);
  const navigations = getCmsNavigations();

  return (
    <AdminPage title={t.homeTitle()} description={t.homeDescription()} variant="workbench">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {collections.map(([slug, config]) => (
          <Card
            key={slug}
            title={<Link href={`/admin/cms/${slug}`}>{localizedCmsLabel({ label: config.labels.plural, translate: labelsT.format })}</Link>}
            actions={[
              <Link key="view" href={`/admin/cms/${slug}`}>{t.viewEntries()}</Link>,
              <Link key="create" href={`/admin/cms/${slug}/new`}>{t.createNew()}</Link>,
            ]}
          >
            <p>{t.collectionDescription( { name: localizedCmsLabel({ label: config.labels.singular, translate: labelsT.format }) })}</p>
          </Card>
        ))}
        {collections.length === 0 ? <Empty description={t.noCollections()} /> : null}
        {navigations.map((navigation) => (
          <Card
            key={navigation.navigationKey}
            title={<Link href={`/admin/cms/navigation/${navigation.navigationKey}`}>{localizedCmsLabel({ label: navigation.label, translate: labelsT.format })}</Link>}
            actions={[<Link key="open" href={`/admin/cms/navigation/${navigation.navigationKey}`}>{t.openBuilder()}</Link>]}
          >
            <p>{navigation.description
              ? localizedCmsLabel({ label: navigation.description, translate: labelsT.format })
              : t.manageNavigation( { name: localizedCmsLabel({ label: navigation.label, translate: labelsT.format }) })}</p>
          </Card>
        ))}
        <Card title={t.mediaLibrary()} actions={[<Link key="media" href="/admin/cms/media">{t.viewMedia()}</Link>]}>
          <p>{t.mediaDescription()}</p>
        </Card>
        <Card title={t.tags()} actions={[<Link key="tags" href="/admin/cms/tags">{t.manageTags()}</Link>]}>
          <p>{t.manageContentTags()}</p>
        </Card>
      </div>
    </AdminPage>
  );
}
