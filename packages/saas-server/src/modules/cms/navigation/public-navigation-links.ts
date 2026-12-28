import "server-only";

import { contentConfig } from "@xsaas/app/config/content-sources.ts";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";

// Enabled collections have a useful landing page even before their first publication.
export function getPublicNavigationLinks() {
  return {
    hasBlogPosts: contentConfig.collections.blog.enabled,
    hasDocsPages: contentConfig.collections.docs.enabled || INDEXED_DOCS_ROUTES.length > 0,
  };
}
