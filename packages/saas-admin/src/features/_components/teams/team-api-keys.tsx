"use client";
import { clientAdminCustomerApiKeysMessages, clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Typography } from "antd";
import { useState } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminTeamApiKey, AdminTeamSectionList } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { AdminApiKeysLedger } from "../admin-api-keys-ledger";

/** @aiPurpose Render admin team api keys within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function AdminTeamApiKeys({
  teamId,
  apiKeys,
}: {
  teamId: string;
  apiKeys: AdminTeamSectionList<AdminTeamApiKey>;
}) {
  const t = useMessages(clientAdminTeamsMessages);
  const keyT = useMessages(clientAdminCustomerApiKeysMessages);
  const router = useRouter();
  const [success, setSuccess] = useState(false);
  const { items, hasMore } = apiKeys;

  const revocationNotice = keyT.revocationNotice();
  const description = hasMore
    ? t.apiKeysTruncated({ count: items.length, notice: revocationNotice })
    : t.apiKeysDescription({ notice: revocationNotice });

  return (
    <Card title={t.apiKeysTitle({ count: items.length, suffix: hasMore ? "+" : "" })} extra={<Link href={`/admin/api-keys?teamId=${encodeURIComponent(teamId)}`}>{keyT.title()}</Link>}>
      <Typography.Paragraph>{description}</Typography.Paragraph>
      {success ? <Alert type="success" showIcon message={t.toastRevokeKeySuccess()} /> : null}
      <AdminApiKeysLedger
        apiKeys={items}
        renderSubject={(apiKey) => (
          <Link href={`${ADMIN_USERS_PATH}/${apiKey.ownerId}`} className="hover:underline">
            {apiKey.ownerEmail || apiKey.ownerId}
          </Link>
        )}
        scopeTeamIdOf={() => teamId}
        ownerIdOf={(apiKey) => apiKey.ownerId}
        onRevoked={() => {
          setSuccess(true);
          router.refresh();
        }}
      />
    </Card>
  );
}
