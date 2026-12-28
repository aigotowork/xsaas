"use client";

import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientSettingsSecurityMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getApiKeysAction, getConnectedAppsAction } from "@xsaas/app/generated/browser/account.ts";
import { getMySessionsAction } from "@xsaas/app/generated/browser/sessions.ts";
import { authClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { SettingsForm } from "./settings-form";
import { LanguageForm } from "./language-form";
import { SessionsClient } from "./sessions/sessions.client";
import { PasskeysList } from "./security/passkey.client";
import SSOButtons from "../auth/_components/sso-buttons";
import { McpConnectSection } from "./api-mcp/_components/mcp-connect-section";
import { ConnectedAppsList } from "./api-mcp/connected-apps-list";
import { ApiKeysManager } from "../api-access/api-keys/api-keys-manager";
import { useHttpRead } from "../../runtime/use-http-read";
import { HttpResource } from "../../runtime/product-session";
import { usePublicConfigStore } from "../../runtime/state/public-config";
import { useSessionStore } from "../../runtime/state/session";
import { PageErrorState } from "../feedback/page-error-state";

/** @aiPurpose Edit the current profile and language using shared HTTP forms.
 * @aiUsage Mount at /settings inside the settings layout. */
export function ProfileScreen() {
  return <div className="flex flex-col gap-6"><SettingsForm /><LanguageForm /></div>;
}

/** @aiPurpose Show real account keys, connected grants and agent connection instructions.
 * @aiUsage Mount at /settings/api-mcp; committed account-key metadata is retained only within the current signed identity.
 * @aiBehavior Key refresh errors retain safe metadata with retry; admission refusals and identity changes discard it. */
export function ApiMcpScreen() {
  const session = useSessionStore((state) => state.session);
  const identity = JSON.stringify([session?.id, session?.user.id, session?.selectedTeam]);
  const apps = useHttpRead({ key: "connected-apps", workspaceId: null, read: (options) => getConnectedAppsAction(undefined, options) });
  return <div className="flex flex-col gap-8">
    <AccountKeys key={identity} />
    <HttpResource state={apps}>{(data) => <ConnectedAppsList apps={data} />}</HttpResource>
    <McpConnectSection />
  </div>;
}

/** @aiPurpose Inspect and revoke actual sign-in sessions through the shared contract.
 * @aiUsage Mount at /settings/sessions; completion refreshes both session identity and the HTTP list. */
export function SessionsScreen() {
  const state = useHttpRead({ key: "account-sessions", workspaceId: null, read: (options) => getMySessionsAction(undefined, options) });
  return <HttpResource state={state}>{(sessions) => <SessionsClient sessions={sessions} />}</HttpResource>;
}

/** @aiPurpose Manage native passkeys and linked identity providers from real HTTP state.
 * @aiUsage Mount at /settings/security; provider availability comes from the public configuration projection. */
export function SecurityScreen() {
  const t = useMessages(clientSettingsSecurityMessages);
  const providers = usePublicConfigStore((state) => state.publicConfig?.authProviders);
  const linked = useHttpRead({ key: "linked-accounts", workspaceId: null, read: readLinkedAccounts });
  return <div className="flex flex-col gap-8"><PasskeysList />
    <HttpResource state={linked}>{(linkedProviderIds) => (providers?.length || linkedProviderIds.length) ? <section aria-labelledby="connected-accounts-heading" className="flex flex-col gap-3">
      <h2 id="connected-accounts-heading" className="text-lg font-semibold">{t.connectedAccountsHeading()}</h2>
      <p className="text-sm text-muted-foreground">{t.connectedAccountsDescription()}</p>
      <ul className="flex flex-wrap gap-3 text-sm">{linkedProviderIds.map((id) => <li key={id}>{providers?.find((provider) => provider.id === id)?.name ?? id}</li>)}</ul>
      <SSOButtons mode="link" linkedProviderIds={linkedProviderIds} providers={providers} />
    </section> : null}</HttpResource>
  </div>;
}

function AccountKeys() {
  const state = useHttpRead({ key: "account-keys", workspaceId: null, read: (options) => getApiKeysAction(undefined, options) });
  const [snapshot, setSnapshot] = useState<AccountKeySnapshot | null>(null);
  const refused = Boolean(state.error && state.errorCode !== "SERVICE_UNAVAILABLE" && state.errorCode !== "NETWORK_ERROR");
  // Reconcile before committing children so a refusal cannot leave the old manager usable for one frame.
  if (snapshot && (refused || snapshot.scopeKey !== state.scopeKey)) {
    setSnapshot(null);
  } else if (state.data && state.data !== snapshot?.source) {
    setSnapshot({ source: state.data, data: state.data, scopeKey: state.scopeKey });
  }
  const data = refused ? undefined : (snapshot?.scopeKey === state.scopeKey ? snapshot.data : undefined) ?? state.data;

  function recordCommitted(key: PublicApiKeySummary) {
    setSnapshot((current) => {
      if (!current || key.teamId !== null) {
        return current;
      }
      return { ...current, data: { ...current.data, apiKeys: [key, ...current.data.apiKeys.filter((entry) => entry.id !== key.id)] } };
    });
  }

  if (!data) {
    return <HttpResource state={state}>{(keys) => <ApiKeysManager {...keys} onCommitted={recordCommitted} />}</HttpResource>;
  }
  return <div className="flex flex-col gap-6" aria-busy={state.isLoading}>
    <ApiKeysManager {...data} onCommitted={recordCommitted} />
    {state.error && <PageErrorState message={state.error} />}
  </div>;
}

async function readLinkedAccounts({ signal }: { signal: AbortSignal }) {
  const result = await authClient.listAccounts({ fetchOptions: { signal } });
  signal.throwIfAborted();
  if (result.error || !result.data) {
    return { serverError: { code: result.error?.code ?? "SERVICE_UNAVAILABLE", message: result.error?.message ?? "" } };
  }
  return { data: result.data.filter((account) => account.providerId !== "credential").map((account) => account.providerId) };
}

interface AccountKeySnapshot {
  scopeKey: string;
  source: NonNullable<Awaited<ReturnType<typeof getApiKeysAction>>["data"]>;
  data: NonNullable<Awaited<ReturnType<typeof getApiKeysAction>>["data"]>;
}
