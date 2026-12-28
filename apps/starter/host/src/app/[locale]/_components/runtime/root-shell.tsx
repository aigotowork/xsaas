import "server-only";
import "@xsaas/app/host/src/app/globals.css";

import { Suspense } from "react";
import { NavigationProgress } from "./navigation-progress";
import { SessionClientSync } from "./session/session-client-sync";
import { SessionFeedback } from "./session/session-feedback";

import { ThemeProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/theme.provider.tsx";
import { Analytics } from "@xsaas/app/host/src/app/[locale]/_components/runtime/analytics/analytics.tsx";
import { NavigationTopLoader } from "@xsaas/app/host/src/app/[locale]/_components/runtime/navigation-top-loader.tsx";
import { StreamedMetadataHoister } from "@xsaas/app/host/src/app/[locale]/_components/runtime/streamed-metadata-hoister.tsx";
import { PublicConfigHydrator } from "@xsaas/app/host/src/app/[locale]/_components/runtime/public-config-hydrator.tsx";
import { BrowserAssetCache } from "@xsaas/app/host/src/app/[locale]/_components/runtime/browser-asset-cache.tsx";
import { Toaster } from "@xsaas/ui/components/feedback/sonner.tsx";
import { TooltipProvider } from "@xsaas/ui/components/overlays/tooltip.tsx";
import { BrandMarkProvider } from "@xsaas/ui/assets/families/brand-mark.tsx";
import { LOGO_VIEW_BOX, LOGO_GRADIENT_ID, LOGO_PLANE_PATHS, LOGO_STROKE_WIDTH, LOGO_GRADIENT } from "@xsaas/app/config/constants/logo.ts";
import { FrameworkNavigationProvider } from "@xsaas/saas-vinext/components/framework-navigation-provider.tsx";
import { HTML_DISCOVERY_RELATIONS } from "@xsaas/app/config/constants.ts";
import { getClientMessages } from "@xsaas/i18n/client-messages.ts";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts";
import { LOCALE_DESCRIPTORS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { SiteJsonLd } from "@xsaas/saas-server/modules/seo/index.ts";

interface RootShellProps {
  locale: Locale;
  children: React.ReactNode;
}

const BRAND_MARK_GEOMETRY = {
  viewBox: LOGO_VIEW_BOX,
  gradientId: LOGO_GRADIENT_ID,
  paths: LOGO_PLANE_PATHS,
  strokeWidth: LOGO_STROKE_WIDTH,
  gradient: LOGO_GRADIENT,
};

// The one `<html>`/`<body>` shell, rendered by the single root layout `app/[locale]/layout.tsx`.
// Every route lives under that root so React can keep the DOM — and this `<Toaster>` — alive across
// navigations; a second root would tear the document down and destroy any toast raised before it.
/** @aiPurpose Render the application's sole localized document and shared runtime. @aiUsage Called only by the locale root layout; nested SPA entries own their internal providers. */
export async function RootShell({ locale, children }: RootShellProps) {
  // Only the chrome below renders under this provider's messages; every route group nests its own
  // provider around `children` so a page never ships another group's copy.
  const messages = await getClientMessages({
    locale,
    namespaces: CLIENT_MESSAGE_SCOPES.root.namespaces,
  });

  return (
    <html lang={locale} dir={LOCALE_DESCRIPTORS[locale].direction} suppressHydrationWarning>
      <body className="font-sans antialiased">
        {/* The same relations the `Link` header carries, for agents that read the DOM instead of
            it. React hoists them into `<head>` during the server render, so they do not land in
            the streamed metadata outlet `StreamedMetadataHoister` has to move after hydration. */}
        {HTML_DISCOVERY_RELATIONS.map((relation) => (
          <link key={relation.rel} {...relation} />
        ))}
        {/* Site-wide Organization + WebSite graph, on every page because it describes the site,
            not the route. Page-level schema references these by `@id` rather than repeating them. */}
        <SiteJsonLd />
        <AppIntlProvider locale={locale} messages={messages}>
          <BrandMarkProvider geometry={BRAND_MARK_GEOMETRY}>
            <FrameworkNavigationProvider>
              <BrowserAssetCache />
              <PublicConfigHydrator />
              <StreamedMetadataHoister />
              <NavigationTopLoader />
              <Suspense>
                <NavigationProgress />
              </Suspense>
              <ThemeProvider
                attribute="class"
                defaultTheme="light"
                enableSystem
              >
                <SessionClientSync />
                <TooltipProvider
                  delayDuration={100}
                  skipDelayDuration={50}
                >
                  {children}
                  <Analytics />
                </TooltipProvider>
                <SessionFeedback />
              </ThemeProvider>
              <Toaster richColors closeButton position="top-right" expand duration={7000} />
            </FrameworkNavigationProvider>
          </BrandMarkProvider>
        </AppIntlProvider>
      </body>
    </html>
  );
}
