import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsLabelsMessages, clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Compose a tag's language context, editable fields and referenced entries. */
import { Alert, Card, Empty, Tag } from "antd";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { redirect } from "@xsaas/saas-admin/runtime/errors.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { TagForm } from "../_components/tag-form";
import { TagLocaleSwitcher } from "../_components/tag-locale-switcher";
import { CmsEntryStatusBadge } from "../../_components/cms-entry-status-badge";

/** @aiPurpose Read one tag and compose editing beside its real usage. @aiUsage Translation copy warnings are retained on the newly created sibling route. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const { id, locale } = params;
  const query = searchParams;
  const [t, labelsT] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }), getMessages({ locale: contextLocale, module: clientAdminCmsLabelsMessages }),
  ]);
  const data = await browserActionClient.getAdminCmsTagDetail({ id }, { signal });
  if (!data) {
    return redirect({ href: "/admin/cms/tags", locale });
  }
  const { tag, localeSiblings, entriesByCollection } = data;
  const totalEntries = Object.values(entriesByCollection).reduce((sum, entries) => sum + entries.length, 0);

  return <AdminPage title={t.editTag()} description={t.editTagDescription()} variant="editor"
    breadcrumbs={[{ title: t.homeTitle(), href: "/admin/cms" }, { title: t.tags(), href: "/admin/cms/tags" }, { title: tag.name }]}>
    {query.translation === "copied" && <Alert type="warning" showIcon message={t.translationCopyWarning()} />}
    <TagLocaleSwitcher key={tag.id} slug={tag.slug} currentLocale={tag.locale} siblings={localeSiblings} />
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <TagForm key={tag.id} mode="edit" tag={tag} />
      <Card title={t.tagUsage()}>
        <p>{t.tagUsageDescription( { entries: totalEntries, collections: Object.keys(entriesByCollection).length })}</p>
        {totalEntries === 0 ? <Empty description={t.tagUsageEmpty()} /> : <div className="flex flex-col gap-6">
          {Object.entries(entriesByCollection).map(([collectionSlug, entries]) => {
            const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
            const name = collection ? localizedCmsLabel({ label: collection.labels.plural, translate: labelsT.format }) : collectionSlug;
            return <section key={collectionSlug} className="flex flex-col gap-3">
              <h2>{name} <Tag>{t.entryCount( { count: entries.length })}</Tag></h2>
              {entries.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/cms/${collectionSlug}/${entry.id}`} className="min-w-0 break-words">{entry.title} <span>/{entry.slug}</span></Link>
                <CmsEntryStatusBadge status={entry.status} />
              </div>)}
            </section>;
          })}
        </div>}
      </Card>
    </div>
  </AdminPage>;
}

