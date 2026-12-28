import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx";
import { SiteShell } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/site-shell.tsx";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";

/** @aiPurpose Supply authentication chrome and localized form feedback. @aiUsage Framework auth routes retain native callbacks and use shared React forms. */
export default function AuthLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  return (
    <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.auth.namespaces}>
      <FeatureValidationProvider>
        <SiteShell params={params} renderFooter={false}>
          {children}
        </SiteShell>
      </FeatureValidationProvider>
    </ClientMessagesProvider>
  );
}
