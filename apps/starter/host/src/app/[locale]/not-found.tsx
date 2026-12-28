/** @aiPurpose Render a localized recovery destination while leaving 404 status handling to the framework. */
import "server-only";

import { RecoveryState } from "@xsaas/app/host/src/app/[locale]/_components/recovery/recovery-state.tsx";
import { getClientMessages } from "@xsaas/i18n/client-messages.ts";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getLocale } from "@xsaas/saas-vinext/i18n/server.ts";
import { FrameworkNavigationProvider } from "@xsaas/saas-vinext/components/framework-navigation-provider.tsx";

/** @aiPurpose Explain missing content and offer working exits. @aiUsage The framework supplies no params and may render this boundary independently of the root layout. */
export default async function NotFound() {
  const locale = await getLocale();
  const messages = await getClientMessages({ locale, namespaces: CLIENT_MESSAGE_SCOPES.recovery.namespaces });

  return (
    <AppIntlProvider locale={locale} messages={messages}>
      <FrameworkNavigationProvider>
        <RecoveryState kind="not-found" />
      </FrameworkNavigationProvider>
    </AppIntlProvider>
  );
}
