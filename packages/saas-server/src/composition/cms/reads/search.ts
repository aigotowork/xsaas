import type { CmsSearchQuery, CmsSearchRow } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CACHE_TAGS, setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { createCmsSearchRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { getCmsSearchCollectionConfig } from "@xsaas/saas-server/modules/cms/search/selectors.ts";

export async function readCachedCmsSearchResults(input: CmsSearchQuery): Promise<CmsSearchRow[]> {
  "use cache: remote";
  setCacheScope({ tags: [CACHE_TAGS.cmsSearchCollection(input.collectionSlug)], ttl: "6 hours" });
  const config = getCmsSearchCollectionConfig(input.collectionSlug);
  return createCmsSearchRepo({ db: () => getDB(), d1: env.D1_DB }).query({ ...input, navigationKey: config.navigationKey });
}
