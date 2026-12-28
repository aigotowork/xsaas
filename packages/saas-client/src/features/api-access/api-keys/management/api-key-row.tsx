"use client";

import { CredentialRow } from "@xsaas/saas-client/features/api-access/credentials/credential-ledger.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { formatApiKeyHint } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { EditApiKeyScopesDialog } from "@xsaas/saas-client/features/api-access/api-keys/permissions/edit-api-key-scopes-dialog.tsx";
import { RevokeApiKeyDialog } from "@xsaas/saas-client/features/api-access/api-keys/management/revoke-api-key-dialog.tsx";

/** @aiPurpose Present one public API key summary and its permitted lifecycle controls.
 * @aiUsage Supply safe metadata and grant-edit admission; issuance secrets belong only to the delivery dialog. */
export function ApiKeyRow({ apiKey, teamName, canChangeGrants }: {
  apiKey: PublicApiKeySummary;
  teamName?: string;
  canChangeGrants: boolean;
}) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const locale = useLocale();
  return (
    <CredentialRow
      title={apiKey.name}
      titleBadge={
        <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
          {formatApiKeyHint({ keyPrefix: apiKey.keyPrefix, last4: apiKey.last4 })}
        </code>
      }
      facts={[
        t.createdLabel({ date: formatDate(apiKey.createdAt, locale) }),
        apiKey.lastUsedAt
          ? t.lastUsedLabel({ date: formatDate(apiKey.lastUsedAt, locale) })
          : t.lastUsedNever(),
        apiKey.expiresAt
          ? t.expiresLabel({ date: formatDate(apiKey.expiresAt, locale) })
          : t.expiresNever(),
      ]}
      actions={
        <>
          <EditApiKeyScopesDialog apiKey={apiKey} teamName={teamName} disabled={!canChangeGrants} />
          <RevokeApiKeyDialog apiKey={apiKey} />
        </>
      }
      scopes={apiKey.scopes}
      scopeTeamId={apiKey.teamId}
    />
  );
}
