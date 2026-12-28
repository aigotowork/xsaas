/** @aiPurpose Present canonical tags, usage and translation coverage with an Ant Design table. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Empty, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { CmsTag } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { LocaleCoverageBadges } from "../../_components/locale-coverage-badges";

/** @aiPurpose Keep Ant Design table callbacks inside the client boundary. @aiUsage Supply server-read canonical rows and group coverage. */
export function TagsTable({ tags, coverage, showTranslations }: TagsTableProps) {
  const t = useMessages(clientAdminCmsMessages);
  const columns: ColumnsType<TagRow> = [
    { title: t.name(), dataIndex: "name", render: (_, tag) => <Link href={`/admin/cms/tags/${tag.id}`}>{tag.name}</Link> },
    { title: t.slug(), dataIndex: "slug" },
    { title: t.color(), dataIndex: "color", render: (color: string | null) => color ? <Tag color={color}>{color}</Tag> : "—" },
    { title: t.description(), dataIndex: "description", render: (value: string | null) => value || "—" },
    { title: t.usedIn(), dataIndex: "entryCount" },
    ...(showTranslations ? [{ title: t.translations(), key: "translations", render: (_: unknown, tag: TagRow) => <LocaleCoverageBadges translatedLocales={coverage.get(tag.slug) ?? new Set<Locale>()} /> }] : []),
    { title: t.actions(), key: "actions", render: (_, tag) => <Link href={`/admin/cms/tags/${tag.id}`}>{t.edit()}</Link> },
  ];
  return <Table<TagRow> rowKey="id" columns={columns} dataSource={tags} pagination={false} scroll={{ x: 900 }}
    locale={{ emptyText: <Empty description={t.noTags()} /> }} />;
}

interface TagRow extends CmsTag {
  entryCount: number;
}
interface TagsTableProps {
  tags: TagRow[];
  coverage: Map<string, Set<Locale>>;
  showTranslations: boolean;
}
