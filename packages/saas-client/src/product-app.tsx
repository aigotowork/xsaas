"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { ThemeProvider } from "next-themes";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { RouterNavigationProvider } from "./runtime/navigation";
import { FeatureValidationProvider } from "./runtime/feature-validation-provider";
import { RouterQueryAdapter } from "./runtime/router-query-adapter.tsx";

export interface ProductAppProps {
  locale: Locale;
  basename?: string;
  messages: MessageTree;
  routes: ReactNode;
  routerMode?: "declarative" | "data";
  ownsPath(pathname: string): boolean;
}

/** @aiPurpose Compose a reusable React product workspace from application-owned routes and messages.
 * @aiUsage Render the same entry in Vite and the production client boundary; basename is the locale prefix only.
 * @aiBehavior React Router owns internal URLs; paths outside ownsPath leave the workspace through the host. Mount the environment's Toaster once outside this entry. */
export function ProductApp({ locale, basename, messages, routes, ownsPath, routerMode = "declarative" }: ProductAppProps) {
  const routerBase = basename ?? localizedPathname({ pathname: "/", locale });
  return <AppIntlProvider locale={locale} messages={messages}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <FeatureValidationProvider>
        {routerMode === "data" ? <ProductDataRouter basename={routerBase} routes={routes} ownsPath={ownsPath} /> : <BrowserRouter basename={routerBase}>
          <NuqsAdapter>
            <RouterNavigationProvider ownsPath={ownsPath}>{routes}</RouterNavigationProvider>
          </NuqsAdapter>
        </BrowserRouter>}
      </FeatureValidationProvider>
    </ThemeProvider>
  </AppIntlProvider>;
}

function ProductDataRouter({ basename, routes, ownsPath }: Pick<ProductAppProps, "routes" | "ownsPath"> & { basename: string }) {
  const [router, setRouter] = useState<ReturnType<typeof createBrowserRouter> | null>(null);
  useEffect(() => {
    const instance = createBrowserRouter([{ path: "*", element: <RouterQueryAdapter><RouterNavigationProvider ownsPath={ownsPath}>{routes}</RouterNavigationProvider></RouterQueryAdapter> }], { basename });
    setRouter(instance);
    return () => instance.dispose();
  }, [basename, routes, ownsPath]);
  return router ? <RouterProvider router={router} /> : <main aria-busy="true" />;
}
