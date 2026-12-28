/** @aiPurpose Show the new public credential and connection guidance within one-time delivery. */
"use client";
import { clientMcpMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";


import type { ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { ApiScopeDisclosure } from "@xsaas/saas-client/features/api-access/scopes/api-scope-disclosure.tsx";
import { AssistantIcon as Bot } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { ApiKeySecretPanel } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-secret-panel.tsx";
import { RestApiQuickstart } from "@xsaas/saas-client/features/api-access/api-keys/rest-api-quickstart.tsx";
import { ConnectAgentGuide } from "@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx";
import { Separator } from "@xsaas/ui/components/layout/separator.tsx";

/**
 * The settings dialog's second mode: the one and only time a public key's secret is shown, with the
 * quickstart for the public REST API and MCP endpoint beside it.
 */
/** @aiPurpose Show the new public credential and connection guidance within one-time delivery.
 * @aiUsage Pass only the creation response and fixed route context; onDone clears delivery state.
 */
export function ApiKeySecretReveal({ secret, apiKey, teamName, onDone }: { secret: string; apiKey: Pick<ApiKeySummary, "name" | "scopes" | "teamId">; teamName?: string; onDone: () => void }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tMcp = useMessages(clientMcpMessages);

  return (
    <ApiKeySecretPanel
      secret={secret}
      title={t.secretTitle()}
      description={t.secretDescription()}
      onDone={onDone}
    >
      <div className="flex flex-col gap-2">
        <p className="break-words font-medium">{apiKey.name}</p>
        <p className="text-sm text-muted-foreground">{apiKey.teamId ? t.teamContext({ team: teamName ?? apiKey.teamId }) : t.accountContext()}</p>
        <ApiScopeDisclosure scopes={apiKey.scopes} teamId={apiKey.teamId} />
      </div>
      {/* The only place a real secret is ever interpolated into a snippet. */}
      <RestApiQuickstart apiKey={secret} />
      <Separator />
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Bot className="h-4 w-4 text-muted-foreground" />
          {tMcp.title()}
        </p>
        <ConnectAgentGuide apiKey={secret} defaultAuthFlavor="api-key" />
      </div>
    </ApiKeySecretPanel>
  );
}
