import "server-only";
import { cache } from "react";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { CMS_TAGS_CACHE_TAGS } from "@xsaas/saas-server/modules/cms/cache/cms-section-cache-tags.ts";
import { createCmsTagReader } from "@xsaas/saas-server/modules/cms/tags/reader.ts";
import { createCmsTagReadRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsTagReader } from "@xsaas/saas-server/modules/cms/tags/contracts.ts";
import type { GetCmsTagsParams } from "@xsaas/saas-server/modules/cms/tags/types.ts";
import type { CmsStatusFilter } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";
function store() { return createCmsTagReadRepo({ db: () => getDB() }); }
export function createApplicationCmsTagReader(): CmsTagReader {
  return createCmsTagReader({ store: store(), readCachedTags: getCmsTags, findById: getCmsTagByIdOnce, readTaggedEntries: ({ tagId, status }) => readTaggedEntriesOnce(tagId, status) });
}
// Keep Vinext remote cache bodies at module scope: captured service instances cannot be serialized.
export async function getCmsTags(params?: GetCmsTagsParams) {
  "use cache: remote";
  setCacheScope({ tags: CMS_TAGS_CACHE_TAGS, ttl: CMS_DATA_CACHE_TTL });
  return createApplicationCmsTagReader().getFreshCmsTags(params);
}
const getCmsTagByIdOnce = cache(async (id: string) => store().findById(id));
const readTaggedEntriesOnce = cache(async (tagId: string, status: CmsStatusFilter) => store().listTaggedEntries({ tagId, status }));
