import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCmsSearchService } from "@xsaas/saas-server/modules/cms/search/cms-search.ts";
import type { CmsSearchService } from "@xsaas/saas-server/modules/cms/search/index.ts";
import { createCmsSearchRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { readCachedCmsSearchResults } from "./reads/search";
export function createApplicationCmsSearchService(): CmsSearchService {
  return createCmsSearchService({ store: createCmsSearchRepo({ db: () => getDB(), d1: env.D1_DB }), readResults: readCachedCmsSearchResults });
}
