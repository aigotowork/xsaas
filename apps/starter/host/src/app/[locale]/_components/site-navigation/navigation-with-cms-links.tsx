import "server-only";

import { Navigation } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/navigation.tsx";
import { getPublicNavigationLinks } from "@xsaas/saas-server/modules/cms/navigation/public-navigation-links.ts";

export function NavigationWithCmsLinks() {
  const { hasBlogPosts, hasDocsPages } = getPublicNavigationLinks();

  return (
    <Navigation
      hasBlogPosts={hasBlogPosts}
      hasDocsPages={hasDocsPages}
    />
  );
}
