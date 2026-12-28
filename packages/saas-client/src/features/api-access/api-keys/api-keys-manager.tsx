/** @aiPurpose Manage credential metadata and local lifecycle actions within a fixed audience. */
"use client";
import { clientErrorsMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { CredentialIcon as KeyRound } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { CreateApiKeyDialog } from "@xsaas/saas-client/features/api-access/api-keys/creation/create-api-key-dialog.tsx";
import { CredentialLedger } from "@xsaas/saas-client/features/api-access/credentials/credential-ledger.tsx";
import { EmptyStateCard } from "@xsaas/saas-client/components/empty-state-card.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { API_DOCS_PATH, MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { Alert, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
// The reference lives under `app/[locale]`, so it needs the locale-prefixing Link.
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ApiKeyRow } from "@xsaas/saas-client/features/api-access/api-keys/management/api-key-row.tsx";
import type { ApiKeyFeatureAvailability, PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";

interface ApiKeysManagerProps {
  apiKeys: PublicApiKeySummary[];
  /** Set for a team-scoped key list; the permission check happens server-side. */
  teamId?: string;
  teamName?: string;
  featureState: ApiKeyFeatureAvailability;
  onCommitted?: (key: PublicApiKeySummary) => void;
}

/** @aiPurpose Manage credential metadata and local lifecycle actions within a fixed audience.
 * @aiUsage Supply authorized public metadata and feature state; onCommitted receives safe creation metadata for the caller's identity-scoped list.
 */
export function ApiKeysManager({ apiKeys, teamId, teamName, featureState, onCommitted }: ApiKeysManagerProps) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const capacity = teamId ? MAX_API_KEYS_PER_TEAM : MAX_API_KEYS_PER_USER;
  const capacityReached = apiKeys.length >= capacity;
  const canChangeGrants = featureState === "enabled";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t.title()}</h2>
          {/* A team key is confined to its team, so the personal copy would over-promise here. */}
          <p className="max-w-prose text-sm text-muted-foreground">
            {t.format.rich(teamId ? "teamDescription" : "description", {
              link: (chunks) => (
                <Link
                  href={API_DOCS_PATH}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>

        <CreateApiKeyDialog teamId={teamId} teamName={teamName} disabled={!canChangeGrants || capacityReached} onCommitted={onCommitted} />
      </div>

      <p className="text-sm text-muted-foreground">{teamId ? t.teamContext({ team: teamName ?? teamId }) : t.accountContext()}</p>
      <ApiKeyAvailability featureState={featureState} />
      {capacityReached ? <Alert><AlertDescription>{t.capacityReached({ max: capacity })}</AlertDescription></Alert> : null}

      {apiKeys.length === 0 ? (
        <EmptyStateCard
          icon={KeyRound}
          title={t.emptyTitle()}
          description={t.emptyDescription()}
        />
      ) : (
        <CredentialLedger>
          {apiKeys.map((apiKey) => (
            <ApiKeyRow key={apiKey.id} apiKey={apiKey} teamName={teamName} canChangeGrants={canChangeGrants} />
          ))}
        </CredentialLedger>
      )}

      <p className="text-xs text-muted-foreground">
        {t.rotationGuidance()}
      </p>
      <p className="text-xs text-muted-foreground">{t.revocationDelayNote()}</p>
      <p className="text-xs text-muted-foreground">{t.activeListNote()}</p>
    </div>
  );
}

function ApiKeyAvailability({ featureState }: { featureState: ApiKeyFeatureAvailability }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tErrors = useMessages(clientErrorsMessages);
  const router = useRouter();
  if (featureState === "enabled") {
    return null;
  }
  return <Alert><AlertDescription>
    {t.format(featureState === "disabled" ? "featureDisabled" : "errorFeatureUnavailable")}
    {featureState === "unavailable" ? <Button type="button" size="sm" variant="outline" onClick={() => router.refresh()}>{tErrors.retry()}</Button> : null}
  </AlertDescription></Alert>;
}
