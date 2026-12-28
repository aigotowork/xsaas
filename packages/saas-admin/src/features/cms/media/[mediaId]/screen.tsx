import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsLabelsMessages, clientAdminCmsMessages, clientAdminCmsToolsMediaMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { Button, Card, Descriptions, Empty, Tag } from "antd";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import { CmsEntryStatusBadge } from "../../_components/cms-entry-status-badge";
import { formatFileSize } from "../_components/format-file-size";
import { EditAltText } from "./_components/edit-alt-text";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";

/** @aiPurpose Present media facts and references without moving server reads into the browser. @aiUsage The page query restores the library range on return. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const locale = contextLocale;
  const { mediaId } = params;
  const { page: pageParam } = searchParams;
  const [t, cmsT, labelsT] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsToolsMediaMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminCmsLabelsMessages }),
  ]);
  const result = await browserActionClient.getCmsMediaDetails({ mediaId }, { signal });
  if (!result) {
    notFound();
  }
  const { media, relatedEntries } = result;
  const imageUrl = `${CMS_IMAGES_API_ROUTE}/${media.bucketKey}`;
  const page = getValidPageNumber({ value: pageParam }) ?? 1;
  const libraryHref = `/admin/cms/media?page=${page}`;
  const entriesByCollection = Object.groupBy(relatedEntries, (entry) => entry.collection);

  return <AdminPage title={t.detailTitle()} description={media.fileName} variant="detail"
    breadcrumbs={[{ title: cmsT.homeTitle(), href: "/admin/cms" }, { title: t.title(), href: libraryHref }, { title: media.fileName }]}
    extra={<Link href={libraryHref}>{t.backToLibrary()}</Link>}>
    <div className="grid gap-6 md:grid-cols-2">
      <Card title={t.preview()}>
        {media.mimeType.startsWith("image/") ? <div className="relative aspect-video w-full">
          <img src={imageUrl} alt={media.alt || media.fileName} className="absolute inset-0 h-full w-full object-contain" />
        </div> : <Empty description={t.noPreview()} />}
        <Button href={imageUrl} target="_blank" rel="noopener noreferrer" className="mt-4">{t.openNewTab()}</Button>
      </Card>
      <Card title={t.fileInformation()}>
        <Descriptions column={1} items={[
          { key: "name", label: t.fileName(), children: media.fileName },
          { key: "type", label: t.type(), children: <Tag>{media.mimeType}</Tag> },
          { key: "size", label: t.size(), children: formatFileSize({ bytes: media.sizeInBytes, locale }) },
          ...(media.width && media.height ? [{ key: "dimensions", label: t.dimensions(), children: t.pixelDimensions( { width: media.width, height: media.height }) }] : []),
          { key: "uploaded", label: t.uploaded(), children: <><ClientRelativeTime value={media.createdAt} locale={locale} /><p>{formatDateTime(media.createdAt, locale)}</p></> },
          { key: "key", label: t.r2Key(), children: <code className="break-all">{media.bucketKey}</code> },
        ]} />
        <EditAltText mediaId={media.id} currentAlt={media.alt} />
      </Card>
    </div>
    <Card title={t.usedInEntries()}>
      <p>{t.usageDescription( { entries: relatedEntries.length, collections: Object.keys(entriesByCollection).length })}</p>
      {relatedEntries.length === 0 ? <Empty description={t.noUsage()} /> : <div className="flex flex-col gap-6">
        {Object.entries(entriesByCollection).map(([collectionSlug, entries]) => {
          if (!entries) {
            return null;
          }
          const collection = cmsConfig.collections[collectionSlug as CollectionsUnion];
          const name = localizedCmsLabel({ label: collection?.labels.plural || collectionSlug, translate: labelsT.format });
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
  </AdminPage>;
}

