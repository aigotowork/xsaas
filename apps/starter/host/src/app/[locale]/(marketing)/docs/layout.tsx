import { Suspense } from "react";

import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import { DocsNavigationChrome, DocsNavigationChromeFallback } from "./_components/docs-navigation-chrome";

export default async function DocsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;

  return (
    <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.docs.namespaces}>
      <div className="border-t">
        <div className="mx-auto max-w-screen-2xl lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
          <Suspense fallback={<DocsNavigationChromeFallback />}>
            <DocsNavigationChrome locale={locale} />
          </Suspense>

          <div className="min-w-0">
            {children}
          </div>
        </div>
      </div>
    </ClientMessagesProvider>
  );
}
