"use client";

import { Alert, Button, Card, Empty, Flex, Table, Tag, Typography, type TableColumnsType } from "antd";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminCustomerApiKey, AdminCustomerApiKeyWorkspace } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { formatApiKeyHint } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { AdminCredentialScopes } from "../../_components/api/admin-credential-scopes";

/** @aiPurpose Render customer key results within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CustomerKeyResults({ query, workspace, invalid, navigate, onRevoke }: {
  query: AdminCustomerApiKeyQuery;
  workspace: AdminCustomerApiKeyWorkspace | null;
  invalid: boolean;
  navigate: (changes: Partial<AdminCustomerApiKeyQuery>) => void;
  onRevoke: (key: AdminCustomerApiKey) => void;
}) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const router = useRouter();
  if (invalid) {
    return <Alert type="error" showIcon message={t.invalidQuery()} action={<Link href="/admin/api-keys">{t.reset()}</Link>} />;
  }
  if (!workspace) {
    return <Alert type="error" showIcon message={t.unavailable()} action={<Button onClick={() => router.refresh()}>{t.refresh()}</Button>} />;
  }
  return <CustomerKeyTable query={query} workspace={workspace} navigate={navigate} onRevoke={onRevoke} />;
}

function CustomerKeyTable({ query, workspace, navigate, onRevoke }: {
  query: AdminCustomerApiKeyQuery;
  workspace: AdminCustomerApiKeyWorkspace;
  navigate: (changes: Partial<AdminCustomerApiKeyQuery>) => void;
  onRevoke: (key: AdminCustomerApiKey) => void;
}) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const locale = useLocale();
  function date(value: Date | null) {
    return value ? formatDateTime(value, locale) : t.unknown();
  }
  const columns: TableColumnsType<AdminCustomerApiKey> = [
    { key: "name", title: t.name(), render: (_, key) => <CustomerKeyIdentity apiKey={key} onInspect={() => navigate({ keyId: key.id, auditPage: 1 })} /> },
    { key: "owner", title: t.owner(), render: (_, key) => key.userId ? <Link href={`/admin/users/${encodeURIComponent(key.userId)}`}>{key.ownerLabel ?? key.userId}</Link> : t.unknown() },
    { key: "team", title: t.team(), render: (_, key) => key.teamId ? <Link href={`/admin/teams/${encodeURIComponent(key.teamId)}`}>{key.teamLabel ?? key.teamId}</Link> : t.account() },
    { key: "status", title: t.status(), render: (_, key) => <Tag>{t.format(`statuses.${key.status}`)}</Tag> },
    { key: "scopes", title: t.scopes(), render: (_, key) => <AdminCredentialScopes scopes={key.scopes} teamId={key.teamId} /> },
    { key: "created", title: t.createdAt(), render: (_, key) => date(key.createdAt) },
    { key: "used", title: t.lastUsedAt(), render: (_, key) => key.lastUsedAt ? date(key.lastUsedAt) : t.format(query.view === "history" ? "unknown" : "neverUsed") },
    { key: "expiry", title: t.expiresAt(), render: (_, key) => key.expiresAt ? date(key.expiresAt) : t.noExpiry() },
    { key: "revoked", title: t.revokedAt(), render: (_, key) => key.revokedAt ? date(key.revokedAt) : t.notRevoked() },
    { key: "actions", title: t.actions(), render: (_, key) => <Button danger disabled={query.view === "history" || !key.userId || key.status === "revoked"} onClick={() => onRevoke(key)}>{t.revoke()}</Button> },
  ];
  return (
    <Card><Table<AdminCustomerApiKey> rowKey="rowId" columns={columns} dataSource={workspace.items} size="small" scroll={{ x: "max-content" }}
      locale={{ emptyText: <Empty description={t.format(query.userId || query.teamId || query.query || query.status !== "all" ? "filteredEmpty" : query.view === "history" ? "historyEmpty" : "empty")} /> }}
      pagination={{ current: workspace.page, pageSize: workspace.pageSize, total: workspace.totalCount,
        pageSizeOptions: [10, 20, 50, 100], showSizeChanger: true,
        showTotal: (total) => t.total({ count: total }),
        onChange: (page, pageSize) => navigate({ page: pageSize === query.pageSize ? page : 1, pageSize, keyId: undefined, auditPage: 1 }),
      }} /></Card>
  );
}

function CustomerKeyIdentity({ apiKey, onInspect }: { apiKey: AdminCustomerApiKey; onInspect: () => void }) {
  return <Flex vertical>
    <Button type="link" onClick={onInspect}>{apiKey.name ?? apiKey.id}</Button>
    <Typography.Text code>{apiKey.keyPrefix && apiKey.last4 ? formatApiKeyHint({ keyPrefix: apiKey.keyPrefix, last4: apiKey.last4 }) : apiKey.id}</Typography.Text>
  </Flex>;
}
