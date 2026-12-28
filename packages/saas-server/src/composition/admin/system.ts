/** @aiPurpose Select concrete system-maintenance providers for guarded requests. */
import "server-only";
import { env } from "cloudflare:workers";
import { createAdminSystemActions, createKvPageCacheStore, type AdminSystemActions } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/configuration/index.ts";
import { DOCS_EDGE_HTML_PATHNAMES } from "@xsaas/saas-server/modules/cms/cache/cms-navigation-page-purge.ts";
import { getCmsSearchCacheTags, getSearchableCollections, isCollectionSearchEnabled } from "@xsaas/saas-server/modules/cms/search/index.ts";
import { createApplicationCmsCacheService } from "../cms/cache";
import { createApplicationCmsSearchService } from "../cms/search";
import { createApplicationCloudflareZonePurge } from "@xsaas/saas-cloudflare/composition/cloudflare.ts";
import { createApplicationEdgeHtmlCache, createApplicationWorkersCachePurger } from "@xsaas/saas-cloudflare/composition/edge.ts";
import { BLOG_LISTING_ROUTES, STATIC_PUBLIC_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";

// The public pages every install serves, locale-free. `EdgeHtmlPagePurger` adds the locale prefix,
// so a pathname here must never carry one. The CMS pages come from the page collector below.
const ALWAYS_PUBLIC_EDGE_HTML_PATHNAMES: readonly string[] = [
  ...STATIC_PUBLIC_ROUTES.map(({ pathname }) => pathname),
  ...BLOG_LISTING_ROUTES.map(({ pathname }) => pathname),
  ...DOCS_EDGE_HTML_PATHNAMES,
];

/** @aiPurpose Supply cache and CMS mechanisms without retaining request resources. @aiUsage Create only inside an already authorized page, action or API request. */
export function createApplicationAdminSystemActions(): AdminSystemActions {
  return createAdminSystemActions({
    pageCache: createKvPageCacheStore({ cache: env.KV_STORE }),
    workersCache: createApplicationWorkersCachePurger(),
    zoneCache: createApplicationCloudflareZonePurge(),
    publicPages: { listPathnames: listPublicPagePathnames },
    edgeCache: createApplicationEdgeHtmlCache(),
    cms: { assertEnabled: assertCmsEnabled, searchableCollections: getSearchableCollections, isSearchEnabled: isCollectionSearchEnabled,
      rebuildSearchIndex: (collection) => createApplicationCmsSearchService().rebuildCmsSearchIndex(collection),
      invalidateSearch: (collection) => createApplicationCmsCacheService().runCmsCacheInvalidation({ tags: getCmsSearchCacheTags(collection) }),
      invalidateAll: () => createApplicationCmsCacheService().invalidateAllCmsCaches() },
  });
}

// Use the complete public invalidation inventory; the existing static fallback still permits bounded cache cleanup on collection failure.
async function listPublicPagePathnames(): Promise<string[]> {
  const pathnames = new Set<string>(ALWAYS_PUBLIC_EDGE_HTML_PATHNAMES);

  try {
    const [{ collectPublicPages }, { createApplicationSeoPageService }] = await Promise.all([
      import("@xsaas/saas-server/modules/seo/sitemap/index.ts"), import("../seo/index"),
    ]);
    for (const { pathname } of await collectPublicPages({ pages: createApplicationSeoPageService() })) {
      // A fork's `previewUrl` may return an absolute or protocol-relative URL, which
      // `EdgeHtmlPagePurger` would take as a cache key of its own rather than a pathname to localize.
      if (pathname.startsWith("/") && !pathname.startsWith("//")) {
        pathnames.add(pathname);
      }
    }
  } catch (error) {
    // A partial purge is still correct; `EDGE_HTML_CACHE_TTL_SECONDS` bounds what it missed.
    console.error("listPublicPagePathnames: collecting public pages failed", error);
  }

  return Array.from(pathnames);
}

