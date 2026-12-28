/** @aiPurpose Handle account API-key revocation through the shared administration ledger. */
"use client";
import { clientAdminCustomerApiKeysMessages, clientAdminUserDetailMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Empty, Space, Tag } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminApiKeySummary } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { AdminApiKeysLedger } from "../admin-api-keys-ledger";

/** @aiPurpose Inspect live account keys and revoke through the common ledger. @aiUsage Keep the owning account ID alongside each mutation and refresh server facts after success. */
export function UserApiKeys({ userId, apiKeys }: { userId: string; apiKeys: AdminApiKeySummary[] }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const keyT = useMessages(clientAdminCustomerApiKeysMessages);
  const router = useRouter();
  const [revoked, setRevoked] = useState(false);

  return (
    <Card title={t.apiKeysTitle({ count: apiKeys.length })} extra={<Link href={`/admin/api-keys?userId=${encodeURIComponent(userId)}`}>{keyT.title()}</Link>}>
      <Space direction="vertical" size="middle" className="w-full">
        <p>{t.apiKeysDescription({ notice: keyT.revocationNotice() })}</p>
        {revoked ? <Alert type="success" message={t.toastRevokeKeySuccess()} showIcon /> : null}
        {apiKeys.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.apiKeysEmpty()} /> : <AdminApiKeysLedger
        apiKeys={apiKeys}
        renderSubject={(apiKey) => (
          apiKey.teamId
            ? <Tag>{apiKey.teamName ?? apiKey.teamId}</Tag>
            : usersT.accountCredential()
        )}
        scopeTeamIdOf={(apiKey) => apiKey.teamId}
        ownerIdOf={() => userId}
        onRevoked={() => {
          setRevoked(true);
          router.refresh();
        }}
        />}
      </Space>
    </Card>
  );
}
