/** @aiPurpose Inspect OAuth grants and retain the outcome of account-scoped revocation. */
"use client";
import { clientAdminOperationsKeyLedgerMessages, clientAdminUserDetailMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { Alert, App, Button, Card, Empty, Modal, Space, Table, Tag } from "antd";
import type { TableColumnsType } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import type { ConnectedApp } from "@xsaas/saas-server/modules/oauth/index.ts";
import { revokeUserConnectedAppAction } from "@xsaas/app/generated/browser/administration.ts";
import { AdminCredentialScopes } from "../api/admin-credential-scopes";
import { RelativeDateCell } from "../relative-date-cell";

/** @aiPurpose Revoke the selected grant with its real user and grant IDs. @aiUsage Pass the single credential read; failed mutations leave confirmation and the page result visible. */
export function UserConnectedApps({ userId, apps }: { userId: string; apps: ConnectedApp[] }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const credentialT = useMessages(clientAdminOperationsKeyLedgerMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [pending, setPending] = useState<ConnectedApp | null>(null);
  const [outcome, setOutcome] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const { executeAsync: revokeApp, isExecuting } = useAction(revokeUserConnectedAppAction, {
    onError: ({ error }) => {
      const text = error.serverError?.message || t.toastRevokeAppError();
      setOutcome({ type: "error", text });
      void message.error(text);
    },
    onSuccess: () => {
      const text = t.toastRevokeAppSuccess();
      setOutcome({ type: "success", text });
      void message.success(text);
      setPending(null);
      router.refresh();
    },
  });
  async function confirmRevoke() {
    if (!pending || isExecuting) {
      return;
    }
    try {
      await revokeApp({ userId, grantId: pending.grantId });
    } catch {
      const text = t.toastRevokeAppError();
      setOutcome({ type: "error", text });
      void message.error(text);
    }
  }
  const columns: TableColumnsType<ConnectedApp> = [
    {
      title: usersT.name(), key: "name",
      render: (_, app) => <Space wrap><span>{app.name ?? t.unknownApp()}</span><Tag color={app.isVerified ? "success" : "warning"}>{app.isVerified ? t.verified() : t.unverified()}</Tag></Space>,
    },
    { title: usersT.clientId(), dataIndex: "clientId", render: (value: string) => <code>{value}</code> },
    { title: usersT.authorizedAt(), key: "grantedAt", render: (_, app) => <RelativeDateCell value={app.grantedAt ? new Date(app.grantedAt) : null} emptyLabel={t.unknownDate()} /> },
    { title: t.columnAction(), key: "action", render: (_, app) => <Button danger disabled={isExecuting} onClick={() => { setOutcome(null); setPending(app); }}>{t.revoke()}</Button> },
  ];
  return (
    <Card title={t.connectedAppsTitle( { count: apps.length })}>
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <p>{t.connectedAppsDescription()}</p>
        {outcome ? <Alert type={outcome.type} message={outcome.text} showIcon /> : null}
        <Table
          rowKey="grantId"
          dataSource={apps}
          columns={columns}
          pagination={false}
          scroll={{ x: "max-content" }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.connectedAppsEmpty()} /> }}
          expandable={{ columnTitle: <span className="sr-only">{credentialT.scopes()}</span>, expandedRowRender: (app) => <AdminCredentialScopes scopes={app.scopes} /> }}
        />
      </Space>
      <Modal
        open={pending !== null}
        title={t.revokeAppTitle()}
        okText={isExecuting ? t.revoking() : t.revoke()}
        cancelText={usersT.cancel()}
        okButtonProps={{ danger: true }}
        confirmLoading={isExecuting}
        cancelButtonProps={{ disabled: isExecuting }}
        closable={!isExecuting}
        maskClosable={!isExecuting}
        keyboard={!isExecuting}
        onCancel={() => setPending(null)}
        onOk={() => { void confirmRevoke(); }}
      >
        {pending ? t.revokeAppDescription( { name: pending.name ?? t.unknownApp() }) : null}
        {outcome?.type === "error" ? <Alert type="error" showIcon message={outcome.text} /> : null}
      </Modal>
    </Card>
  );
}
