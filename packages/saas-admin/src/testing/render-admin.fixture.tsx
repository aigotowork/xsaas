import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";
import { RouterNavigationProvider } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminConsoleProvider } from "../features/_components/console/console-provider";

/** @aiPurpose Render real administration presentation with its pure browser providers. @aiUsage Screen and panel tests supply locale/query inputs and prefilled query state when reads suspend. */
export async function renderAdmin({ children, locale = DEFAULT_LOCALE, queryClient = new QueryClient() }: {
  children: ReactNode;
  locale?: Locale;
  queryClient?: QueryClient;
}) {
  const messages = await loadCatalog(locale);
  return renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}>
    <QueryClientProvider client={queryClient}><MemoryRouter><RouterNavigationProvider>
      <AdminConsoleProvider><FeatureValidationProvider><NuqsTestingAdapter>{children}</NuqsTestingAdapter></FeatureValidationProvider></AdminConsoleProvider>
    </RouterNavigationProvider></MemoryRouter></QueryClientProvider>
  </AppIntlProvider>);
}
