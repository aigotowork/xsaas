/** @aiPurpose Compose public credential creation and ephemeral delivery without changing routes. */
"use client";
import { clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { createApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";

import { ApiKeyCreationDialog } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-creation-dialog.tsx";
import { ApiKeySecretReveal } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-secret-reveal.tsx";
import { CreateApiKeyForm } from "@xsaas/saas-client/features/api-access/api-keys/creation/create-api-key-form.tsx";

/** The settings surface's key creation: the shared dialog, with the public form and reveal. */
/** @aiPurpose Compose public credential creation and ephemeral delivery without changing routes.
 * @aiUsage Supply a fixed team context where present and disable creation from server-projected availability.
 * @aiBehavior Report only committed metadata to onCommitted; refresh after explicit secret acknowledgment.
 */
export function CreateApiKeyDialog({ teamId, teamName, disabled = false, onCommitted }: {
  teamId?: string; teamName?: string; disabled?: boolean;
  onCommitted?: (key: PublicApiKeySummary) => void;
}) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const router = useRouter();

  return (
    <ApiKeyCreationDialog
      disabled={disabled}
      triggerLabel={t.createButton()}
      renderForm={({ onCreated, onPendingChange }) => <CreateApiKeyForm teamId={teamId} teamName={teamName} onCreated={(delivery) => {
        onCommitted?.(createdKeyMetadata(delivery.key));
        onCreated(delivery);
      }} onPendingChange={onPendingChange} />}
      renderSecret={({ secret, key, onDone }) => (
        <ApiKeySecretReveal secret={secret} apiKey={key} teamName={teamName} onDone={() => {
          onDone();
          // A failed refresh may navigate the document and erase an unsaved secret.
          router.refresh();
        }} />
      )}
    />
  );
}

function createdKeyMetadata(key: NonNullable<Awaited<ReturnType<typeof createApiKeyAction>>["data"]>["key"]): PublicApiKeySummary {
  return {
    id: key.id, name: key.name, keyPrefix: key.keyPrefix, last4: key.last4, scopes: key.scopes, teamId: key.teamId,
    createdAt: new Date(key.createdAt), lastUsedAt: key.lastUsedAt === null ? null : new Date(key.lastUsedAt),
    expiresAt: key.expiresAt === null ? null : new Date(key.expiresAt),
  };
}
