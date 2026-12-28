import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { EDGE_HTML_CACHE_TTL_SECONDS, EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { adminEdgeHtmlPurgeResultSchema, adminPurgeCountResultSchema, adminSystemActionResultSchema, adminSystemCollectionBodySchema, adminSystemPurgeConfirmBodySchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
const COLLECTION_BODY_NOTE = "The JSON body is required even when it is empty: send `{}` to act on every collection, or " +
  "`{\"collection\":\"<slug>\"}` for one. An unknown slug is rejected as an invalid field.";
const CONFIRM_BODY_NOTE = "This operation is destructive, so it takes an explicit confirmation: the JSON body must be " +
  "`{\"confirm\":true}`. A request without it, or with any other value, is refused as an invalid " +
  "field and purges nothing.";
export const adminCmsSystemContract = {
  adminRebuildSearchIndex: adminOperation({
    operationId: "adminRebuildSearchIndex",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Rebuild the CMS search index",
    description: "Re-reads every published entry of a searchable CMS collection and rewrites its full-text " +
      "search rows from scratch, then drops the cached search results for it. Use it after a " +
      "bulk import or when search returns stale or missing entries. Omit `collection` to rebuild " +
      "every collection that has search enabled. Rejects a collection whose search is disabled, " +
      "and rejects the whole request when no collection has search enabled at all. The work is " +
      "proportional to the number of entries. The rebuild is safe to repeat, and a rebuild that " +
      "overlaps another rebuild of the same collection only does the same work twice. " +
      COLLECTION_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/search-index/rebuild",
    successStatus: 200,
    successDescription: "What was rebuilt.",
    input: z.object({ body: adminSystemCollectionBodySchema }),
    output: adminSystemActionResultSchema,
  }),
  adminClearSearchCache: adminOperation({
    operationId: "adminClearSearchCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Clear the CMS search result cache",
    description: "Drops the cached search results of a CMS collection, so the next query is answered from " +
      "the search index instead of a stored response. It does not touch the index itself — use " +
      "the rebuild operation when the index is wrong rather than the cache. Omit `collection` " +
      "to clear every collection. Rejects a collection whose search is disabled. " +
      COLLECTION_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/search-cache/clear",
    successStatus: 200,
    successDescription: "What was cleared.",
    input: z.object({ body: adminSystemCollectionBodySchema }),
    output: adminSystemActionResultSchema,
  }),
  adminClearCmsCache: adminOperation({
    operationId: "adminClearCmsCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Clear every cached CMS read",
    description: "Invalidates the cache tags behind every CMS entry, collection listing, navigation tree, " +
      "and redirect map, plus the cached search results. The next request for each of those " +
      "reads the database again. Takes no arguments and returns a sentence naming what ran. When a " +
      "CDN purge in it fails, the sentence names the failure and the request still answers 200; " +
      "repeat it to retry.",
    scope: "admin:write",
    method: "POST",
    path: "/system/cms-cache/clear",
    successStatus: 200,
    successDescription: "What was cleared.",
    input: z.object({}),
    output: adminSystemActionResultSchema,
  })
};
export const adminSystemContract = {
  adminPurgeKvPageCache: adminOperation({
    operationId: "adminPurgeKvPageCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Purge the KV page cache",
    description: "Deletes every rendered-page key the Worker stores in KV: the Vinext page cache and the " +
      "Markdown twins of the public pages. The next visitor renders each page again, so a large " +
      "purge costs origin work. Returns `deletedKeyCount`, the number of keys actually deleted. " +
      "It empties no CMS cache tag and no CDN cache; those are separate operations. " +
      CONFIRM_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/kv-page-cache/purge",
    successStatus: 200,
    successDescription: "How many cache keys were deleted.",
    input: z.object({ body: adminSystemPurgeConfirmBodySchema }),
    output: adminPurgeCountResultSchema,
  }),
  adminPurgeCdnCache: adminOperation({
    operationId: "adminPurgeCdnCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Purge the Workers CDN cache",
    description: "Purges everything this zone holds in Workers Caching, for every URL at once: the " +
      "sitemap, robots.txt, llms.txt, the generated OpenGraph cards, `/markdown/*` and the " +
      "`.md` twins, the docs search responses, and the published OpenAPI document. There is no " +
      "per-path form. It never clears the stored anonymous HTML pages, which live in the Cache " +
      "API and have their own purge operation, and it never deletes a KV key. Every edge " +
      "location refetches those machine responses from the Worker afterwards, so expect a " +
      "traffic spike on a busy deployment. Refused with `PRECONDITION_FAILED` when the runtime " +
      "offers no Workers Caching purge, as in local development. Answers with a server error " +
      "naming the reason when Cloudflare refuses the purge. " +
      CONFIRM_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/cdn-cache/purge",
    successStatus: 200,
    successDescription: "What was purged.",
    input: z.object({ body: adminSystemPurgeConfirmBodySchema }),
    output: adminSystemActionResultSchema,
  }),
  adminPurgeEdgeHtmlCache: adminOperation({
    operationId: "adminPurgeEdgeHtmlCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Purge the stored edge HTML pages",
    description: "Deletes the stored anonymous copies of the public HTML pages from the Cloudflare Cache " +
      "API. The Cache API is per data center, so this clears the data center that answers this " +
      "request; with Smart Placement enabled that is the one that stored the pages. When the " +
      "zone purge is configured, it also purges every stored page in every other location by " +
      "key prefix. Without it, a copy in any other location expires on its own within " +
      `${EDGE_HTML_CACHE_TTL_SECONDS} seconds. It touches neither the KV page cache nor ` +
      "Workers Caching — both are separate operations. The pages named are the ones the " +
      "sitemap knows: the static public routes, the blog listing and facet pages, the " +
      "published CMS entry pages, and the docs pages, each in every served locale. Returns " +
      "`deletedKeyCount`, the number of stored pages actually deleted, and `zonePurge`, the " +
      "result in the other locations: `ok`; `unconfigured` when the zone purge is not " +
      "configured; `none` when there was nothing to send; or `failed` when Cloudflare refused " +
      "it. A `failed` purge still answers 200, because the local delete ran, but the other " +
      "locations keep their old copies until they expire, within " +
      `${EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES} minutes. Retry the operation later. ` +
      CONFIRM_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/edge-html-cache/purge",
    successStatus: 200,
    successDescription: "How many stored pages were deleted, and the zone-wide result.",
    input: z.object({ body: adminSystemPurgeConfirmBodySchema }),
    output: adminEdgeHtmlPurgeResultSchema,
  }),
  adminPurgeCloudflareCdnCache: adminOperation({
    operationId: "adminPurgeCloudflareCdnCache",
    serverAction: false,
    tags: [ADMIN_API_TAGS.system],
    summary: "Purge the whole Cloudflare CDN cache",
    description: "Purges the whole zone cache at Cloudflare, for every URL the Worker serves: the stored " +
      "HTML page copies in every data center and every machine response alike. It does not " +
      "reach the files that Workers Static Assets serves, such as `/_next/static/*`: those " +
      "keep their own cache. It is global, not per data center, and it is the same purge the deploy workflow " +
      "runs after a release. There is no per-path form. Every location refetches from the " +
      "Worker afterwards, so expect a traffic spike and slower first responses on a busy " +
      "deployment. Refused with `PRECONDITION_FAILED` when the Worker has no Cloudflare " +
      "credential for the purge: it needs a `CLOUDFLARE_API_TOKEN` carrying the Cache Purge " +
      "permission and a `CLOUDFLARE_ACCOUNT_ID`, or a `CLOUDFLARE_ZONE_ID` naming the zone. " +
      "Answers with a server error naming the reason when Cloudflare refuses the purge. " +
      CONFIRM_BODY_NOTE,
    scope: "admin:write",
    method: "POST",
    path: "/system/cloudflare-cdn-cache/purge",
    successStatus: 200,
    successDescription: "What was purged.",
    input: z.object({ body: adminSystemPurgeConfirmBodySchema }),
    output: adminSystemActionResultSchema,
  })
};
