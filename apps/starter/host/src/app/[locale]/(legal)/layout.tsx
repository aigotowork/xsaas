import { type ReactNode } from "react";

import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx";
import { SiteShell } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/site-shell.tsx";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

export default function LegalLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  return (
    <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.legal.namespaces}>
      <SiteShell params={params}>
        <div className="min-h-screen bg-background px-4 py-12">
          <div className="max-w-3xl mx-auto px-6 bg-muted/50 rounded-xl shadow-lg py-12">
            <div className="prose prose-gray dark:prose-invert max-w-none">
              {children}
            </div>
          </div>
        </div>
      </SiteShell>
    </ClientMessagesProvider>
  );
}
