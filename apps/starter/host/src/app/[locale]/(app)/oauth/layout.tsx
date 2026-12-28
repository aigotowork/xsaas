/** @aiPurpose Supply consent copy without loading other signed-in domains. */
import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** @aiPurpose Scope OAuth messages to consent routes. @aiUsage App Router OAuth subtree layout. */
export default function OAuthMessagesLayout({ children, params }: {
  children: React.ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  return <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.appOauth.namespaces}>{children}</ClientMessagesProvider>;
}
