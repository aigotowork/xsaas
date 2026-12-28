/** @aiPurpose Own registration restriction pagination, mutations and retained results. */
"use client";
import { clientAdminBlockedEmailsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Card, Flex, Table } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useCallback, useEffect, useState } from "react";

import { ADMIN_TABLE_PAGE_SIZE_OPTIONS } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { adminDeleteBlockedEmailAction as deleteBlockedEmailAction } from "@xsaas/app/generated/browser/admin-blocked-emails.ts";
import { getBlockedEmailsAction } from "@xsaas/app/generated/browser/administration.ts";
import { useAdminTablePagination } from "../use-admin-table-pagination";
import { AddBlockedEmailDialog } from "./add-blocked-email-dialog";
import { createBlockedEmailColumns, type BlockedEmailRow } from "./columns";

/** @aiPurpose Present the real server page and single-entry actions. @aiUsage Mount once under AdminPage and NuqsAdapter. */
export function BlockedEmailsTable() {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  const { message } = App.useApp();
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const { page, pageSize, onPageChange, onPageSizeChange } = useAdminTablePagination();
  const { execute: fetchEntries, result, status } = useAction(getBlockedEmailsAction);
  const { executeAsync: deleteEntry } = useAction(deleteBlockedEmailAction);
  const data = result.data;
  const loading = status === "executing" || status === "idle";
  const loadError = result.serverError?.message || (status === "hasErrored" ? t.loadError() : undefined);

  const reload = useCallback(() => { fetchEntries({ page, pageSize }); }, [fetchEntries, page, pageSize]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    if (!loading && data?.page === page && page > Math.max(1, data.totalPages)) {
      void onPageChange(Math.max(1, data.totalPages) - 1);
    }
  }, [data, loading, page, onPageChange]);

  function added() {
    setFeedback({ type: "success", text: t.addedToast() });
    if (page > 1) {
      void onPageChange(0);
    } else {
      reload();
    }
  }

  async function remove(entry: BlockedEmailRow): Promise<boolean> {
    const deleted = await deleteEntry({ params: { id: entry.id } }).catch(() => undefined);
    if (!deleted?.data?.success) {
      const text = deleted?.serverError?.message || t.removeError();
      setFeedback({ type: "error", text });
      void message.error(text);
      return false;
    }
    setFeedback({ type: "success", text: t.removed() });
    void message.success(t.removed());
    reload();
    return true;
  }

  const columns = createBlockedEmailColumns({
    labels: { pattern: t.pattern(), matches: t.matches(), reason: t.reason(), addedBy: t.addedBy(), added: t.added(), actions: t.actions() },
    onDelete: remove,
  });

  return (
    <Flex vertical gap="middle">
      <Alert type="info" showIcon message={t.scopeNotice()} />
      <Flex justify="end"><AddBlockedEmailDialog onAdded={added} /></Flex>
      {feedback ? <Alert type={feedback.type} showIcon message={feedback.text} /> : null}
      {loadError ? <Alert type="error" showIcon message={t.error( { message: loadError })} /> : null}
      <Card>
        <BlockedEmailRows data={data} columns={columns} loadError={loadError} loading={loading}
          pagination={{ page, pageSize, onPageChange, onPageSizeChange }} />
      </Card>
    </Flex>
  );
}

function BlockedEmailRows({ data, columns, loadError, loading, pagination }: {
  data: NonNullable<Awaited<ReturnType<typeof getBlockedEmailsAction>>>["data"];
  columns: ReturnType<typeof createBlockedEmailColumns>;
  loadError: string | undefined;
  loading: boolean;
  pagination: Pick<ReturnType<typeof useAdminTablePagination>, "page" | "pageSize" | "onPageChange" | "onPageSizeChange">;
}) {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  const { page, pageSize, onPageChange, onPageSizeChange } = pagination;
  return (
    <Table<BlockedEmailRow>
      rowKey="id"
      columns={columns}
      dataSource={loadError ? [] : data?.entries ?? []}
      loading={{ spinning: loading, tip: t.loading() }}
      locale={{ emptyText: loadError ? t.loadError() : t.empty() }}
      scroll={{ x: 900 }}
      pagination={{
        current: page,
        pageSize,
        total: data?.totalCount ?? 0,
        showSizeChanger: true,
        pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS,
        onChange: (nextPage, nextSize) => {
          if (nextSize !== pageSize) {
            onPageSizeChange(nextSize);
          } else {
            void onPageChange(nextPage - 1);
          }
        },
      }}
    />
  );
}
