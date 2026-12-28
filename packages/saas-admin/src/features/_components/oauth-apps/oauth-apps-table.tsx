/** @aiPurpose Own OAuth registry loading, URL pagination and consequence-aware mutation confirmation. */
"use client";
import { clientAdminOAuthAppsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Modal, Table, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS } from "@xsaas/app/config/constants.ts";
import { useAdminTablePagination } from "../use-admin-table-pagination";
import { AdminTableBody } from "../console/admin-table-body";
import { deleteOAuthAppAction, getOAuthAppsAction, setOAuthAppVerifiedAction } from "@xsaas/app/generated/browser/administration.ts";
import { createOAuthAppColumns, type OAuthAppRow } from "./columns";

/** @aiPurpose Review individual OAuth clients and their trust state. @aiUsage Mount under NuqsAdapter; pagination uses the service’s real total. */
export function OAuthAppsTable() {
  const t = useMessages(clientAdminOAuthAppsMessages);
  const { message } = App.useApp();
  const { pagination, result, status, refresh } = useOAuthAppPage();
  const [pending, setPending] = useState<PendingOAuthApp | null>(null);
  const { execute: toggleVerified, isExecuting: isVerifying } = useAction(setOAuthAppVerifiedAction, {
    onError: ({ error }) => { void message.error(error.serverError?.message || t.toastVerifyError()); },
    onSuccess: () => { setPending(null); void message.success(t.toastVerifySuccess()); refresh(); },
  });
  const { execute: deleteApp, isExecuting: isDeleting } = useAction(deleteOAuthAppAction, {
    onError: ({ error }) => { void message.error(error.serverError?.message || t.toastDeleteError()); },
    onSuccess: () => { setPending(null); void message.success(t.toastDeleteSuccess()); refresh(); },
  });
  const isMutating = isVerifying || isDeleting;
  const columns = useMemo(() => createOAuthAppColumns({
    handlers: { onToggleVerified: (row) => setPending({ kind: "verify", row }), onDelete: (row) => setPending({ kind: "delete", row }), disabled: isMutating },
    labels: { name: t.columnName(), clientId: t.columnClientId(), source: t.columnSource(), verified: t.columnVerified(), created: t.columnCreated(), lastRenewed: t.columnLastRenewed(), actions: t.actions() },
  }), [isMutating, t.format]);
  function confirmPending() {
    if (!pending || isMutating) {
      return;
    }
    if (pending.kind === "delete") {
      deleteApp({ clientId: pending.row.clientId });
      return;
    }
    toggleVerified({ clientId: pending.row.clientId, isVerified: !pending.row.verifiedAt });
  }
  const data = result.data;
  const failed = Boolean(result.serverError || result.validationErrors);

  return <div className="flex flex-col gap-4">
    {failed ? <Alert type="error" showIcon message={result.serverError?.message || t.loadError()} action={<Button onClick={refresh}>{t.retry()}</Button>} /> : null}
    <OAuthAppRows rows={data?.apps ?? []} total={data?.totalCount ?? 0} columns={columns} failed={failed}
      loading={status === "executing" || status === "idle"} pagination={pagination} />
    <OAuthAppConfirmation pending={pending} isMutating={isMutating} onConfirm={confirmPending} onCancel={() => setPending(null)} />
  </div>;
}

function useOAuthAppPage() {
  const pagination = useAdminTablePagination();
  const { page, pageSize } = pagination;
  const { execute: fetchApps, result, status } = useAction(getOAuthAppsAction);
  const refresh = useCallback(() => { fetchApps({ page, pageSize }); }, [fetchApps, page, pageSize]);
  useEffect(refresh, [refresh]);
  return { pagination, result, status, refresh };
}

function OAuthAppRows({ rows, total, columns, failed, loading, pagination }: {
  rows: OAuthAppRow[]; total: number; columns: ReturnType<typeof createOAuthAppColumns>; failed: boolean; loading: boolean;
  pagination: ReturnType<typeof useAdminTablePagination>;
}) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  const { page, pageSize, onPageChange, onPageSizeChange } = pagination;
  return (
    <Table<OAuthAppRow> rowKey="clientId" columns={columns} dataSource={rows} scroll={{ x: 1100 }}
      components={{ body: { wrapper: AdminTableBody } }}
      loading={{ spinning: loading, tip: t.loading() }} locale={{ emptyText: failed ? t.loadError() : t.empty() }}
      pagination={{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS, onChange: (nextPage, nextSize) => {
        if (nextSize !== pageSize) {
          onPageSizeChange(nextSize);
          return;
        }
        void onPageChange(nextPage - 1);
      } }} />
  );
}

function OAuthAppConfirmation({ pending, isMutating, onConfirm, onCancel }: {
  pending: PendingOAuthApp | null; isMutating: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  const confirmationLabel = pending?.kind === "delete" ? t.deleteAction() : t.format(pending?.row.verifiedAt ? "unverifyAction" : "verifyAction");
  return (
    <Modal open={pending !== null} title={confirmationLabel} okText={confirmationLabel} cancelText={t.cancel()} onOk={onConfirm} onCancel={onCancel}
      confirmLoading={isMutating} okButtonProps={{ danger: pending?.kind === "delete" }} cancelButtonProps={{ disabled: isMutating }} closable={!isMutating} maskClosable={!isMutating} keyboard={!isMutating}>
      <Typography.Paragraph><Typography.Text code copyable className="break-all">{pending?.row.clientId}</Typography.Text></Typography.Paragraph>
      <Typography.Paragraph>{pending?.kind === "delete" ? t.deleteConsequence() : t.format(pending?.row.verifiedAt ? "unverifyConsequence" : "verifyConsequence")}</Typography.Paragraph>
    </Modal>
  );
}

interface PendingOAuthApp { kind: "verify" | "delete"; row: OAuthAppRow }
