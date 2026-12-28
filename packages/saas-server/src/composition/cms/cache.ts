import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { clearNavigationMemos } from "@xsaas/saas-server/modules/cms/navigation/navigation-memos.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { createCmsCacheService, createCmsPagePurger, createCmsPathReader, type CmsCacheService, type CmsPathReader } from "@xsaas/saas-server/modules/cms/cache/server.ts";
import { createCmsCacheRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { revalidateCacheTag } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { purgeWorkersCacheAfterWrite } from "@xsaas/saas-cloudflare/edge/index.ts";
import { createApplicationMarkdownPageCache } from "../content/markdown";
import { createApplicationEdgeHtmlCache, createApplicationWorkersCachePurger } from "@xsaas/saas-cloudflare/composition/edge.ts";
import { getFreshCmsNavigationLivePageCount } from "./reads/navigation";
import { warmCmsEntryPages } from "./reads/warm-pages";
import { createApplicationSchedulerService } from "../scheduler/index";
export function createApplicationCmsPathReader(): CmsPathReader {
  return createCmsPathReader({ store: createCmsCacheRepo({ db: () => getDB() }) });
}
export function createApplicationCmsCacheService(): CmsCacheService {
  const store = createCmsCacheRepo({ db: () => getDB() });
  const paths = createCmsPathReader({ store });
  return createCmsCacheService({ enabled: CMS_ENABLED, store, pages: createCmsPagePurger({ paths, store, purgeEdgeHtmlPages: (input) => createApplicationEdgeHtmlCache().purgePages(input), purgeMarkdownPageCache: (input) => createApplicationMarkdownPageCache().purge(input) }), revalidateCacheTag, clearNavigationMemos,
    purgeWorkersCacheAfterWrite: ({ tags }) => purgeWorkersCacheAfterWrite({ purger: createApplicationWorkersCachePurger(), tags }),
    async readLiveBlogPostCount() {
      const [{ createApplicationFreshContentService }, { getFreshPublishedBlogPostCount }] = await Promise.all([import("../content/index"), import("@xsaas/saas-server/modules/content/blog-visibility.ts")]);
      return getFreshPublishedBlogPostCount({ content: createApplicationFreshContentService() });
    },
    readLiveDocsPageCount: () => getFreshCmsNavigationLivePageCount({ navigationKey: "docs" }), warmCmsEntryPages,
    enqueueCmsRepurge: (input) => createApplicationSchedulerService().enqueueCmsRepurge(input),
  });
}
