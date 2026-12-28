/** @aiPurpose Render media thumbnails, usage, safe deletion and real URL pagination using Ant Design. */
"use client";
import { clientAdminCmsToolsMediaMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { Alert, Empty, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";

import { ImageFileIcon as FileImage } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import type { CmsMedia } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";
import { CMS_IMAGE_EDGE_TTL_DAYS } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { formatFileSize } from "./format-file-size";
import { MediaTableActions } from "./media-table-actions";

/** @aiPurpose Keep media interaction callbacks within the client boundary. @aiUsage Supply the server page and its unmodified pagination. @aiBehavior A purge warning survives removal of the deleted row. */
export function MediaTable({ media, pagination }: MediaTableProps) {
  const t = useMessages(clientAdminCmsToolsMediaMessages);
  const locale = useLocale();
  const router = useRouter();
  const [edgePurgeFailed, setEdgePurgeFailed] = useState(false);
  const columns: ColumnsType<MediaRow> = [
    { title: t.preview(), key: "preview", width: 88, render: (_, item) => (
      <Link href={`/admin/cms/media/${item.id}?page=${pagination.page}`} aria-label={t.viewDetails()}>
        {item.mimeType.startsWith("image/") ? <img src={`${CMS_IMAGES_API_ROUTE}/${item.bucketKey}`} alt={item.alt || item.fileName} width={64} height={64} className="size-16 object-cover rounded" /> : <FileImage size={40} />}
      </Link>
    ) },
    { title: t.fileName(), dataIndex: "fileName", render: (_, item) => <Link href={`/admin/cms/media/${item.id}?page=${pagination.page}`}>{item.fileName}</Link> },
    { title: t.altText(), dataIndex: "alt", render: (alt: MediaRow["alt"]) => alt || t.noAltText() },
    { title: t.type(), dataIndex: "mimeType", render: (value: string) => <Tag>{value}</Tag> },
    { title: t.size(), dataIndex: "sizeInBytes", render: (bytes: number) => formatFileSize({ bytes, locale }) },
    { title: t.usage(), dataIndex: "usageCount", render: (count: number) => count > 0 ? <Tag>{t.entryCount( { count })}</Tag> : t.unused() },
    { title: t.uploaded(), dataIndex: "createdAt", render: (value: MediaRow["createdAt"]) => <ClientRelativeTime value={value} locale={locale} /> },
    { title: t.actions(), key: "actions", width: 130, render: (_, item) => (
      <div className="flex items-center gap-2">
        <Link href={`/admin/cms/media/${item.id}?page=${pagination.page}`}>{t.edit()}</Link>
        <MediaTableActions mediaId={item.id} usageCount={item.usageCount} onDeleted={({ edgePurgeFailed: failed }) => {
          if (failed) {
            setEdgePurgeFailed(true);
          }
          if (media.length === 1 && pagination.page > 1) {
            router.replace(`/admin/cms/media?page=${pagination.page - 1}`);
          } else {
            router.refresh();
          }
        }} />
      </div>
    ) },
  ];

  return <div className="flex flex-col gap-4">
    {edgePurgeFailed && <Alert type="warning" showIcon message={t.edgePurgeFailedTitle()} description={t.edgePurgeFailedDescription( { days: CMS_IMAGE_EDGE_TTL_DAYS })} />}
    <Table<MediaRow> rowKey="id" columns={columns} dataSource={media} scroll={{ x: 1050 }}
      locale={{ emptyText: <Empty description={<><p>{t.emptyTitle()}</p><p>{t.emptyDescription()}</p></>} /> }}
      pagination={{ current: pagination.page, pageSize: pagination.limit, total: pagination.total, showSizeChanger: false,
        onChange: (page) => router.push(`/admin/cms/media?page=${page}`) }} />
    {pagination.pages > 0 && <p>{t.pagination( { page: pagination.page, pages: pagination.pages, total: pagination.total })}</p>}
    {media.length === 0 && pagination.page > 1 && <Link href={`/admin/cms/media?page=${Math.max(1, pagination.pages)}`}>{t.previous()}</Link>}
  </div>;
}

interface MediaRow extends Omit<CmsMedia, "updateCounter"> {
  usageCount: number;
}
interface MediaTableProps {
  media: MediaRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
}
