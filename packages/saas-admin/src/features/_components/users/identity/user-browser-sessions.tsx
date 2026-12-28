/** @aiPurpose Inspect and revoke native browser sessions with retained confirmation and feedback. */
"use client";
import { useState } from "react";
import { Alert, App, Button, Card, Empty, Modal, Space, Table } from "antd";
import type { TableColumnsType } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { listAdminUserSessionsAction, revokeAdminUserSessionAction } from "@xsaas/app/generated/browser/admin-identity.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminUserDetailMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { AdminBrowserSession, AdminBrowserSessionPage } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";

/** @aiPurpose Keep the bounded session page and its mutation result in this user context. @aiUsage Initial data comes from the guarded D1 capability; a failed read never substitutes an empty list. */
export function UserBrowserSessions({ userId, initialPage }: { userId: string; initialPage: AdminBrowserSessionPage | null }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  const { message } = App.useApp();
  const [page, setPage] = useState(initialPage);
  const [readFailed, setReadFailed] = useState(initialPage === null);
  const [pending, setPending] = useState<AdminBrowserSession | null>(null);
  const [outcome, setOutcome] = useState<SessionRevocationOutcome | null>(null);
  const listing = useAction(listAdminUserSessionsAction, {
    onExecute: () => setReadFailed(false),
    onSuccess: ({ data }) => setPage(data),
    onError: () => setReadFailed(true),
  });
  async function loadPage(nextPage: number) {
    try {
      await listing.executeAsync({ userId, page: nextPage });
    } catch {
      setReadFailed(true);
    }
  }
  const revocation = useAppAction({
    action: revokeAdminUserSessionAction,
    feedback: { error: false },
    onSuccess: async ({ data }) => {
      const text = data.revoked ? t.authSessionRevoked() : t.authSessionAbsent();
      setOutcome({ type: data.revoked ? "success" : "info", text });
      void message.success(text);
      setPending(null);
      const nextPage = page && page.items.length === 1 && page.page > 1 ? page.page - 1 : page?.page ?? 1;
      await loadPage(nextPage);
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.authSessionFailed();
      setOutcome({ type: "error", text });
      void message.error(text);
    },
  });
  const busy = listing.isExecuting || revocation.isExecuting;
  async function confirmRevoke() {
    if (!pending || busy) {
      return;
    }
    try {
      await revocation.executeAsync({ userId, sessionId: pending.id });
    } catch {
      setOutcome({ type: "error", text: t.authSessionFailed() });
    }
  }
  const columns: TableColumnsType<AdminBrowserSession> = [
    { title: t.authSessionDevice(), key: "device", render: (_, session) => session.userAgent || t.authUnknown() },
    { title: t.authSessionIp(), key: "ip", render: (_, session) => session.ipAddress || t.authUnknown() },
    { title: usersT.created(), key: "created", render: (_, session) => formatDateTime(session.createdAt, locale) },
    { title: t.authSessionExpires(), key: "expires", render: (_, session) => formatDateTime(session.expiresAt, locale) },
    { title: t.columnAction(), key: "action", render: (_, session) => <Button danger disabled={busy} onClick={() => { setOutcome(null); setPending(session); }}>{t.revoke()}</Button> },
  ];
  return <Card title={t.authSessionsTitle()} extra={<Button disabled={busy} loading={listing.isExecuting} onClick={() => { void loadPage(page?.page ?? 1); }}>{t.authRefresh()}</Button>}>
    <Space direction="vertical" className="w-full">
      <p>{t.authSessionsDescription()}</p>
      {outcome ? <Alert showIcon type={outcome.type} message={outcome.text} /> : null}
      {readFailed ? <Alert showIcon type="error" message={t.authReadFailed()} /> : null}
      {page ? <BrowserSessionRows page={page} busy={busy} loading={listing.isExecuting} columns={columns} onLoad={loadPage} /> : null}
    </Space>
    <BrowserSessionRevocation pending={pending} outcome={outcome} executing={revocation.isExecuting}
      onCancel={() => setPending(null)} onConfirm={() => { void confirmRevoke(); }} />
  </Card>;
}

function BrowserSessionRevocation({ pending, outcome, executing, onCancel, onConfirm }: {
  pending: AdminBrowserSession | null; outcome: SessionRevocationOutcome | null; executing: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  return (
    <Modal open={pending !== null} title={t.authSessionRevokeTitle()} okText={t.revoke()} cancelText={usersT.cancel()}
      confirmLoading={executing} okButtonProps={{ danger: true }} cancelButtonProps={{ disabled: executing }}
      closable={!executing} maskClosable={!executing} keyboard={!executing}
      onCancel={onCancel} onOk={onConfirm}>
      <p>{t.authSessionRevokeDescription()}</p>
      {pending ? <p>{pending.userAgent || t.authUnknown()} · {pending.ipAddress || t.authUnknown()}</p> : null}
      {outcome?.type === "error" ? <Alert showIcon type="error" message={outcome.text} /> : null}
    </Modal>
  );
}

interface SessionRevocationOutcome {
  type: "success" | "info" | "error";
  text: string;
}

function BrowserSessionRows({ page, busy, loading, columns, onLoad }: {
  page: AdminBrowserSessionPage; busy: boolean; loading: boolean; columns: TableColumnsType<AdminBrowserSession>; onLoad: (page: number) => Promise<void>;
}) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  return (
    <>
        <Table rowKey="id" size="small" loading={loading} dataSource={page.items} columns={columns} pagination={false} scroll={{ x: "max-content" }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.authSessionsEmpty()} /> }}
          expandable={{ columnTitle: <span className="sr-only">{usersT.lastUpdated()}</span>, expandedRowRender: (session) => <p>{t.authSessionUpdated({ time: formatDateTime(session.updatedAt, locale) })}</p> }} />
        <Space wrap>
          <Button disabled={busy || page.page === 1} onClick={() => { void onLoad(page.page - 1); }}>{t.authPrevious()}</Button>
          <span>{t.authPage({ page: String(page.page) })}</span>
          <Button disabled={busy || !page.hasMore || page.page >= ADMIN_IDENTITY_LIMITS.maxSessionPage} onClick={() => { void onLoad(page.page + 1); }}>{t.authNext()}</Button>
          <span>{t.authSnapshotAt({ time: formatDateTime(page.capturedAt, locale) })}</span>
        </Space>
    </>
  );
}
