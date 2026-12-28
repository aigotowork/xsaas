import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx";
import { SiteShell } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/site-shell.tsx";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";

/** @aiPurpose Preserve public SSR chrome and localized feedback forms. @aiUsage Marketing routes keep their framework rendering and scoped message supply. */
export default function MarketingLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  return (
    <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.marketing.namespaces}>
      <FeatureValidationProvider>
        <SiteShell params={params}>{children}</SiteShell>
      </FeatureValidationProvider>
    </ClientMessagesProvider>
  );
}
