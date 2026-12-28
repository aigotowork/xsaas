/** @aiPurpose Compose shared site chrome while keeping CMS navigation behind local Suspense. */
import "server-only";

import { Suspense, type ReactNode } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { SiteLayout } from "../../_layouts/site.layout.tsx";
import { Footer } from "./footer";
import { NavigationWithCmsLinksFallback } from "./navigation-with-cms-links-fallback";
import { NavigationWithCmsLinks } from "./navigation-with-cms-links";

/** @aiPurpose Assemble navigation and the optional footer for public route groups. @aiUsage Pass locale params through without awaiting so only the chrome's data boundary suspends. */
export function SiteShell({ children, params, renderFooter = true }: SiteShellProps) {
  return (
    <SiteLayout
      navigation={
        <Suspense fallback={<NavigationWithCmsLinksFallback />}>
          <NavigationWithCmsLinks />
        </Suspense>
      }
      footer={renderFooter ? <Footer params={params} /> : undefined}
    >
      {children}
    </SiteLayout>
  );
}

interface SiteShellProps {
  children: ReactNode;
  params: Promise<{ locale: Locale }>;
  renderFooter?: boolean;
}
