/** @aiPurpose Manage CMS entries with URL-backed filters, translation context and safe deletion. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useMemo, useState } from "react";
import { Link, useRevalidator } from "react-router";
import { Alert, App, Button, Modal, Select, Space, Table, Tag } from "antd";
import type { TableColumnsType } from "antd";
import { parseAsInteger, parseAsNumberLiteral, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES, DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";
import { CMS_STATUS_FILTER_ALL, cmsStatusFilterTuple } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { getCmsCollectionNavigationKey } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import { CmsEntryStatusBadge, getCmsStatusLabel } from "../../_components/cms-entry-status-badge";
import { LocaleCoverageBadges } from "../../_components/locale-coverage-badges";
import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";
import { listCmsEntriesAction, deleteCmsEntryAction } from "@xsaas/app/generated/browser/cms.ts";
import type { CmsEntryListRow } from "@xsaas/saas-server/contracts/browser/cms-types.ts";

const NO_NAVIGATION_ENTRY_SLUGS: string[] = [];
const FILTER_PARSERS = {
  status: parseAsStringLiteral(cmsStatusFilterTuple).withDefault(CMS_STATUS_FILTER_ALL),
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsNumberLiteral(ADMIN_TABLE_PAGE_SIZE_OPTIONS).withDefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE),
};

/** @aiPurpose Find and remove entries without losing the current collection range. @aiUsage Supply configured collection identity and navigation membership by translation-group slug. */
export function CmsEntriesTable({ collection, navigationEntrySlugs = NO_NAVIGATION_ENTRY_SLUGS }: CmsEntriesTableProps) {
  const t = useMessages(clientAdminCmsMessages);
  const locale = useLocale();
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const revalidator = useRevalidator();
  const [filters, setFilters] = useQueryStates(FILTER_PARSERS, { history: "replace", shallow: true });
  const page = getValidPageNumber({ value: filters.page }) ?? 1;
  const { status, pageSize } = filters;
  const [pendingDelete, setPendingDelete] = useState<CmsEntryListRow | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [data, setData] = useState<{ entries: CmsEntryListRow[]; totalCount: number } | null>(null);
  const [reload, setReload] = useState(0);
  const navigationSlugs = useMemo(() => new Set(navigationEntrySlugs), [navigationEntrySlugs]);
  const hasNavigation = Boolean(getCmsCollectionNavigationKey(collection));
  const showLocaleColumns = ENABLED_LOCALES.length > 1;
  const returnTo = `/admin/cms/${collection}?${new URLSearchParams({ status, page: String(page), pageSize: String(pageSize) })}`;
  const { executeAsync: loadEntries, isExecuting } = useAction(listCmsEntriesAction);
  const { execute: deleteEntry, isExecuting: isDeleting } = useAction(deleteCmsEntryAction, {
    onError: () => {
      setDeleteError(true);
      void message.error(t.entryDeleteError());
    },
    onSuccess: ({ data: write }) => {
      warnAfterCmsWrite(write);
      void revalidator.revalidate();
      setPendingDelete(null);
      setDeleteError(false);
      if (data?.entries.length === 1 && page > 1) {
        void setFilters({ page: page - 1 });
      } else {
        setReload((value) => value + 1);
      }
    },
  });

  useEffect(() => {
    let active = true;
    setLoadError(false);
    void loadEntries({ collection, status, limit: pageSize, offset: (page - 1) * pageSize })
      .then((result) => {
        if (!active) {
          return;
        }
        if (result?.data) {
          setData(result.data);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [collection, status, page, pageSize, reload, loadEntries]);

  const columns: TableColumnsType<CmsEntryListRow> = [
    {
      key: "title", title: t.title(), dataIndex: "title", width: 260,
      render: (_value, entry) => (
        <Space direction="vertical" size={4}>
          <Link data-cms-workspace-link to={`/admin/cms/${collection}/${entry.id}?${new URLSearchParams({ returnTo })}`}>{entry.title}</Link>
          {hasNavigation && !navigationSlugs.has(entry.slug) ? <Tag color="warning">{t.notInNavigation()}</Tag> : null}
        </Space>
      ),
    },
    { key: "slug", title: t.slug(), dataIndex: "slug", width: 180 },
    ...(showLocaleColumns ? [{
      key: "translations", title: t.translations(), width: 240,
      render: (_value: unknown, entry: CmsEntryListRow) => (
        <LocaleCoverageBadges translatedLocales={new Set(ENABLED_LOCALES.filter((language) => !entry.missingLocales.includes(language)))} currentLocale={entry.locale} />
      ),
    }] : []),
    {
      key: "status", title: t.status(), width: 180,
      render: (_value, entry) => (
        <Space direction="vertical" size={4}>
          <CmsEntryStatusBadge status={entry.status} />
          {entry.publishedAt && entry.status === "scheduled" ? <ClientRelativeTime value={entry.publishedAt} locale={locale} /> : null}
        </Space>
      ),
    },
    {
      key: "tags", title: t.tags(), width: 200,
      render: (_value, entry) => (entry.tags?.length ?? 0) > 0
        ? <Space size={[0, 4]} wrap>{entry.tags?.map(({ tag }) => <Tag key={tag.id} color={tag.color ?? undefined}>{tag.name}</Tag>)}</Space>
        : "—",
    },
    {
      key: "author", title: t.author(), width: 180,
      render: (_value, entry) => entry.createdByUser
        ? `${entry.createdByUser.firstName ?? ""} ${entry.createdByUser.lastName ?? ""}`.trim() || entry.createdByUser.email
        : t.unknown(),
    },
    {
      key: "updatedAt", title: t.updated(), width: 150,
      render: (_value, entry) => entry.updatedAt ? <ClientRelativeTime value={entry.updatedAt} locale={locale} /> : "—",
    },
    {
      key: "actions", title: t.actions(), fixed: "right", width: 150,
      render: (_value, entry) => (
        <Space>
          <Link data-cms-workspace-link to={`/admin/cms/${collection}/${entry.id}?${new URLSearchParams({ returnTo })}`}><Button size="small">{t.edit()}</Button></Link>
          <Button size="small" danger onClick={() => {
            setDeleteError(false);
            setPendingDelete(entry);
          }}>{t.delete()}</Button>
        </Space>
      ),
    },
  ];
  const siblingCount = pendingDelete && pendingDelete.locale === DEFAULT_LOCALE
    ? Math.max(0, pendingDelete.translationGroupSize - 1)
    : 0;

  return (
    <Space direction="vertical" size="middle" className="w-full">
      <Space wrap>
        <label htmlFor="cms-status-filter">{t.filterStatus()}</label>
        <Select
          id="cms-status-filter"
          value={status}
          style={{ minWidth: 180 }}
          options={cmsStatusFilterTuple.map((value) => ({ value, label: value === CMS_STATUS_FILTER_ALL ? t.all() : getCmsStatusLabel({ status: value, translate: t.format }) }))}
          onChange={(value) => {
            void setFilters({ status: value, page: 1 });
          }}
        />
      </Space>
      {loadError ? <Alert type="error" showIcon message={t.entryLoadError()} action={<Button onClick={() => setReload((value) => value + 1)}>{t.retry()}</Button>} /> : null}
      <Table<CmsEntryListRow>
        rowKey="id"
        columns={columns}
        dataSource={loadError ? [] : data?.entries ?? []}
        loading={isExecuting}
        scroll={{ x: 1300 }}
        pagination={{
          current: page,
          pageSize,
          total: data?.totalCount ?? 0,
          showTotal: (total) => t.entryCount( { count: total }),
          showSizeChanger: true,
          pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS,
          onChange: (nextPage, nextSize) => {
            void setFilters({ page: nextSize === pageSize ? nextPage : 1, pageSize: nextSize });
          },
        }}
      />
      <Modal
        title={t.confirmTitle()}
        open={pendingDelete !== null}
        onCancel={() => {
          if (!isDeleting) {
            setPendingDelete(null);
          }
        }}
        onOk={() => {
          if (pendingDelete && !isDeleting) {
            deleteEntry({ id: pendingDelete.id });
          }
        }}
        okText={isDeleting ? t.deleting() : t.delete()}
        cancelText={t.cancel()}
        okButtonProps={{ danger: true }}
        cancelButtonProps={{ disabled: isDeleting }}
        closable={!isDeleting}
        maskClosable={!isDeleting}
        confirmLoading={isDeleting}
      >
        <p><strong>{pendingDelete?.title}</strong></p>
        <p>{t.cannotUndo()} {t.deleteEntryDescription( { count: siblingCount })}</p>
        {deleteError ? <Alert type="error" showIcon message={t.entryDeleteError()} /> : null}
      </Modal>
    </Space>
  );
}

interface CmsEntriesTableProps {
  collection: CollectionsUnion;
  navigationEntrySlugs?: string[];
}
