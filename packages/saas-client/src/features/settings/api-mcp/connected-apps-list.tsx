"use client";
import { clientSettingsConnectedAppsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { ConnectionIcon as Plug } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { ConfirmDestructiveDialog } from "@xsaas/saas-client/components/confirm-destructive-dialog.tsx";
import { ClientVerificationBadge } from "@xsaas/saas-client/features/api-access/credentials/client-verification-badge.tsx";
import { CredentialLedger, CredentialRow } from "@xsaas/saas-client/features/api-access/credentials/credential-ledger.tsx";
import { EmptyStateCard } from "@xsaas/saas-client/components/empty-state-card.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import type { ConnectedApp } from "@xsaas/saas-server/modules/oauth/index.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { revokeConnectedAppAction } from "@xsaas/app/generated/browser/account.ts";

/** @aiPurpose Inspect and revoke the current account connected application grants.
 * @aiUsage Supply the canonical HTTP grant projection; revocation refreshes the list. */
export function ConnectedAppsList({ apps }: { apps: ConnectedApp[] }) {
  const t = useMessages(clientSettingsConnectedAppsMessages);
  const locale = useLocale();
  const router = useRouter();

  const { executeAsync: revoke } = useAppAction({
    action: revokeConnectedAppAction,
    feedback: {
      success: t.toastRevokeSuccess(),
      error: t.toastRevokeError(),
    },
    onSuccess: () => {
      router.refresh();
    },
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{t.title()}</h2>
        <p className="max-w-prose text-sm text-muted-foreground">{t.description()}</p>
      </div>

      {apps.length === 0 ? (
        <EmptyStateCard
          icon={Plug}
          title={t.emptyTitle()}
          description={t.emptyDescription()}
        />
      ) : (
        <CredentialLedger>
          {apps.map((app) => (
            <CredentialRow
              key={app.grantId}
              title={app.name ?? t.unknownApp()}
              titleBadge={
                <ClientVerificationBadge
                  isVerified={app.isVerified}
                  label={app.isVerified ? t.verifiedBadge() : t.unverifiedBadge()}
                />
              }
              facts={[
                app.grantedAt
                  ? t.grantedLabel( { date: formatDate(new Date(app.grantedAt), locale) })
                  : null,
                <span key="client" className="font-mono">{app.clientId}</span>,
              ]}
              actions={
                <ConfirmDestructiveDialog
                  trigger={
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    />
                  }
                  triggerLabel={t.revoke()}
                  title={t.revokeConfirmTitle()}
                  description={t.revokeConfirmDescription()}
                  confirmLabel={t.revoke()}
                  pendingLabel={t.revoking()}
                  onConfirm={() => revoke({ grantId: app.grantId })}
                />
              }
              scopes={app.scopes}
            />
          ))}
        </CredentialLedger>
      )}
    </div>
  );
}
