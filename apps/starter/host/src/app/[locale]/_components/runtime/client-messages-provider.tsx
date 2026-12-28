/** @aiPurpose Supply each framework subtree's selected message resources. */
import "server-only";

import { getClientMessages } from "@xsaas/i18n/client-messages.ts";
import type { ClientNamespace } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";

interface ClientMessagesProviderProps {
  // Awaited here rather than in the caller so a route group's layout can stay synchronous.
  params: Promise<{ locale: Locale }>;
  namespaces: readonly ClientNamespace[];
  children: React.ReactNode;
}

// The nested provider a route group's layout renders below the root shell. It REPLACES the root
// messages for its subtree instead of merging with them, so `namespaces` must name every namespace
// that subtree reads; `CLIENT_MESSAGE_SCOPES` holds the list and the test that proves it complete.
/** @aiPurpose Load the complete message scope for one route boundary. @aiUsage Pass its declared namespaces; feature roots supply their own behavior adapters. */
export async function ClientMessagesProvider({
  params,
  namespaces,
  children,
}: ClientMessagesProviderProps) {
  const { locale } = await params;
  const messages = await getClientMessages({ locale, namespaces });

  return (
    <AppIntlProvider locale={locale} messages={messages}>
      {children}
    </AppIntlProvider>
  );
}
