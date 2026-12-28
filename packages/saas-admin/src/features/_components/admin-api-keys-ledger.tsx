/** @aiPurpose Share public credential inspection and revocation across admin user and workspace details. */
"use client";

import { Button, Table, Typography, type TableColumnsType } from "antd";
import { useState, type ReactNode } from "react";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminOperationsKeyLedgerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { formatApiKeyHint } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { AdminCredentialScopes } from "./api/admin-credential-scopes";
import { RevokeCustomerApiKeyDialog } from "./api-keys/revoke-customer-api-key-dialog";

/** @aiPurpose Render paginated customer credentials and audit links for the selected scope. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function AdminApiKeysLedger<TKey extends AdminApiKeyRow>({ apiKeys, renderSubject, scopeTeamIdOf, ownerIdOf, onRevoked }: {
  apiKeys: TKey[];
  renderSubject: (apiKey: TKey) => ReactNode;
  scopeTeamIdOf?: (apiKey: TKey) => string | null;
  ownerIdOf: (apiKey: TKey) => string;
  onRevoked: () => void;
}) {
  const t = useMessages(clientAdminOperationsKeyLedgerMessages);
  const locale = useLocale();
  const [pending, setPending] = useState<TKey | null>(null);
  const columns: TableColumnsType<TKey> = [
    { title: t.name(), dataIndex: "name", render: (value: string, key) => <div>{value}<div><Typography.Text code copyable>{formatApiKeyHint({ keyPrefix: key.keyPrefix, last4: key.last4 })}</Typography.Text></div></div> },
    { title: t.subject(), key: "subject", render: (_, key) => renderSubject(key) },
    { title: t.createdAt(), dataIndex: "createdAt", render: (value: Date) => formatDateTime(value, locale) },
    { title: t.lastUsedAt(), dataIndex: "lastUsedAt", render: (value: Date | null) => value ? formatDateTime(value, locale) : t.never() },
    { title: t.expiresAt(), dataIndex: "expiresAt", render: (value: Date | null) => value ? formatDateTime(value, locale) : t.neverExpires() },
    { title: t.scopes(), key: "scopes", render: (_, key) => <AdminCredentialScopes scopes={key.scopes} teamId={scopeTeamIdOf?.(key) ?? null} /> },
    { title: t.revoke(), key: "actions", render: (_, key) => <Button danger onClick={() => setPending(key)}>{t.revoke()}</Button> },
  ];
  return <>
    <Table<TKey> rowKey="id" columns={columns} dataSource={apiKeys} pagination={false} scroll={{ x: 1100 }} />
    {pending ? <RevokeCustomerApiKeyDialog key={pending.id}
      apiKey={{ id: pending.id, name: pending.name, userId: ownerIdOf(pending) }}
      onCancel={() => setPending(null)} onRevoked={() => {
        setPending(null);
        onRevoked();
      }} /> : null}
  </>;
}

interface AdminApiKeyRow {
  id: string;
  name: string;
  keyPrefix: string;
  last4: string;
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
}
