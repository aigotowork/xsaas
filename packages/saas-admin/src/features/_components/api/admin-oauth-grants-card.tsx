/** @aiPurpose Inspect and revoke the current administrator’s OAuth grants with internal scopes. */
"use client";
import { clientAdminOperationsApiMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { App, Button, Card, Modal, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { revokeAdminOAuthGrantAction } from "@xsaas/app/generated/browser/administration.ts";
import { AdminCredentialScopes } from "./admin-credential-scopes";
import { AdminHelpPopover } from "../console/admin-help-popover";

/** @aiPurpose Separate OAuth access from stored API keys. @aiUsage Pass the current admin’s grants and server-resolved scope descriptions. */
export function AdminOAuthGrantsCard({ grants, scopeDescriptions }: { grants: AdminOAuthGrantRow[]; scopeDescriptions: Record<string, string> }) {
  const t = useMessages(clientAdminOperationsApiMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [pending, setPending] = useState<AdminOAuthGrantRow | null>(null);
  const { execute: revoke, isExecuting } = useAction(revokeAdminOAuthGrantAction, {
    onError: ({ error }) => { void message.error(error.serverError?.message || t.grantRevokeError()); },
    onSuccess: () => { setPending(null); void message.success(t.grantRevoked()); router.refresh(); },
  });
  const columns: TableColumnsType<AdminOAuthGrantRow> = [
    { title: t.name(), dataIndex: "name", render: (name: string, grant) => <div>{name}<div><Tag color={grant.isVerified ? "success" : "default"}>{t.format(grant.isVerified ? "verified" : "unverified")}</Tag></div></div> },
    { title: t.clientId(), dataIndex: "clientId", render: (value: string) => <Typography.Text code copyable className="break-all">{value}</Typography.Text> },
    { title: t.approvedAt(), dataIndex: "grantedAt", render: (date: string | null) => date ?? t.approvalUnknown() },
    { title: t.internalScopes(), key: "scopes", render: (_, grant) => <AdminCredentialScopes scopes={grant.scopes} descriptions={scopeDescriptions} /> },
    { title: t.revoke(), key: "actions", render: (_, grant) => <Button danger disabled={isExecuting} onClick={() => setPending(grant)}>{t.revoke()}</Button> },
  ];
  return <>
    <Card styles={{ title: { whiteSpace: "normal" } }} title={t.grantsTitle()} extra={<AdminHelpPopover title={t.internalScopes()}><Typography.Paragraph>{t.grantsDescription.rich({ scope: (chunks) => <code>{chunks}</code> })}</Typography.Paragraph></AdminHelpPopover>}>
      <Table<AdminOAuthGrantRow> rowKey="grantId" columns={columns} dataSource={grants} pagination={false} scroll={{ x: 1000 }} locale={{ emptyText: t.noGrants() }} />
    </Card>
    <Modal open={pending !== null} title={t.grantRevokeTitle()} okText={t.format(isExecuting ? "revoking" : "revoke")} cancelText={t.cancel()} okButtonProps={{ danger: true }} confirmLoading={isExecuting}
      cancelButtonProps={{ disabled: isExecuting }} closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting} onCancel={() => setPending(null)} onOk={() => {
        if (pending && !isExecuting) {
          revoke({ grantId: pending.grantId });
        }
      }}>
      <Typography.Paragraph>{pending?.name}</Typography.Paragraph>{t.grantRevokeDescription()}
    </Modal>
  </>;
}

interface AdminOAuthGrantRow {
  grantId: string; name: string; clientId: string; isVerified: boolean; scopes: string[]; grantedAt: string | null;
}
