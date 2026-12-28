/** @aiPurpose Inspect and revoke the current administrator’s internal API keys. */
"use client";
import { clientAdminCustomerApiKeysMessages, clientAdminOperationsApiMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Modal, Table, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { revokeAdminApiKeyAction } from "@xsaas/app/generated/browser/administration.ts";
import { CreateAdminApiKeyDialog, type AdminApiEndpoints } from "./create-admin-api-key-dialog";
import { AdminCredentialScopes } from "./admin-credential-scopes";
import type { ScopeOption } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { ApiKeyFeatureAvailability } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { AdminHelpPopover } from "../console/admin-help-popover";

/** @aiPurpose Keep internal keys separate from OAuth grants. @aiUsage Supply masked server DTOs and server-resolved internal scope descriptions. */
export function AdminApiKeysPanel({ scopeOptions, endpoints, keys, scopeDescriptions, featureState }: {
  scopeOptions: ScopeOption[]; endpoints: AdminApiEndpoints; keys: AdminApiKeyRow[]; scopeDescriptions: Record<string, string>;
  featureState: ApiKeyFeatureAvailability;
}) {
  const t = useMessages(clientAdminOperationsApiMessages);
  const keysT = useMessages(clientAdminCustomerApiKeysMessages);
  const router = useRouter();
  const { message } = App.useApp();
  const [pending, setPending] = useState<AdminApiKeyRow | null>(null);
  const { execute: revoke, isExecuting } = useAction(revokeAdminApiKeyAction, {
    onError: ({ error }) => { void message.error(error.serverError?.message || t.revokeError()); },
    onSuccess: () => { setPending(null); void message.success(t.revoked()); router.refresh(); },
  });
  const columns: TableColumnsType<AdminApiKeyRow> = [
    { title: t.name(), dataIndex: "name", render: (name: string, key) => <div>{name}<div><Typography.Text code copyable>{key.keyHint}</Typography.Text></div></div> },
    { title: t.createdAt(), dataIndex: "createdAt" },
    { title: t.lastUsedAt(), dataIndex: "lastUsedAt", render: (date: string | null) => date ?? t.neverUsed() },
    { title: t.expiresAt(), dataIndex: "expiresAt", render: (date: string | null) => date ?? t.noExpiry() },
    { title: t.internalScopes(), key: "scopes", render: (_, key) => <AdminCredentialScopes scopes={key.scopes} descriptions={scopeDescriptions} /> },
    { title: t.revoke(), key: "actions", render: (_, key) => <Button danger disabled={isExecuting} onClick={() => setPending(key)}>{t.revoke()}</Button> },
  ];
  return <>
    <Card styles={{ title: { whiteSpace: "normal" } }} title={t.keysTitle()}>
      {featureState !== "enabled" ? <Alert type={featureState === "disabled" ? "warning" : "error"} showIcon message={keysT.format(featureState === "disabled" ? "disabled" : "featureUnavailable")} /> : null}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CreateAdminApiKeyDialog scopeOptions={scopeOptions} endpoints={endpoints} disabled={featureState !== "enabled"} />
        <AdminHelpPopover title={t.internalScopes()}><Typography.Paragraph>{t.keysDescription()}</Typography.Paragraph></AdminHelpPopover>
      </div>
      <Table<AdminApiKeyRow> rowKey="id" columns={columns} dataSource={keys} pagination={false} scroll={{ x: 1100 }} locale={{ emptyText: t.noKeys() }} />
    </Card>
    <Modal open={pending !== null} title={t.revokeTitle()} okText={t.format(isExecuting ? "revoking" : "revoke")} cancelText={t.cancel()} okButtonProps={{ danger: true }} confirmLoading={isExecuting}
      cancelButtonProps={{ disabled: isExecuting }} closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting} onCancel={() => setPending(null)} onOk={() => {
        if (pending && !isExecuting) {
          revoke({ keyId: pending.id });
        }
      }}>
      <Typography.Paragraph>{pending?.name}</Typography.Paragraph>{t.revokeDescription()}
    </Modal>
  </>;
}

interface AdminApiKeyRow {
  id: string; name: string; keyHint: string; scopes: string[]; createdAt: string; lastUsedAt: string | null; expiresAt: string | null;
}
