/** @aiPurpose Run administrator maintenance policy using explicit external capabilities. */
import "server-only";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES, EDGE_HTML_CACHE_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CMS_PURGE_STATUS, type CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { EDGE_HTML_ZONE_PURGE_OUTCOME, type EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import { MARKDOWN_PAGE_CACHE_PREFIX, VINEXT_CACHE_PREFIX } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import type { SystemAction } from "@xsaas/saas-server/contracts/schemas/system-action.schema.ts";
import type { AdminSystemActions, AdminSystemActionResult, AdminSystemActionAvailability, AdminEdgeHtmlPurgeResult, AdminPurgeCountResult, CmsPurgeFailureNote, CmsSystemActionPresentation } from "./contracts";
import type { AdminSystemDependencies } from "./ports";
import { systemActionError } from "./presentation";

const PURGEABLE_KV_CACHE_PREFIXES = [VINEXT_CACHE_PREFIX, MARKDOWN_PAGE_CACHE_PREFIX] as const;
const ROOT_PATHNAME = "/";
// The machine refusal names the credential needed to unblock the operation.
const CLOUDFLARE_CDN_PURGE_MISSING_CONFIG_MESSAGE =
  "The Cloudflare CDN purge is not configured. Give the Worker a CLOUDFLARE_API_TOKEN with the " +
  "Cache Purge permission and a CLOUDFLARE_ACCOUNT_ID, or set CLOUDFLARE_ZONE_ID to name the zone " +
  "directly.";

// The sentences a CMS invalidation adds when one of its purges failed. A retry of the action can fix
// both; a missing zone config cannot, and the panel already warns about it.
const CMS_ZONE_PURGE_FAILED_NOTE =
  "The zone purge failed: other data centers keep their old pages until they expire, within " +
  `${EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES} minutes.`;
const CMS_WORKERS_CACHE_PURGE_FAILED_NOTE =
  "The Workers Caching purge failed: edge copies of the Markdown pages, the sitemap, and the " +
  "other machine responses stay until they expire.";
const CMS_PURGE_RETRY_NOTE = "Run the action again to retry.";
const CMS_PURGE_FAILURE_NOTES = {
  cmsZoneFailed: CMS_ZONE_PURGE_FAILED_NOTE,
  cmsWorkersFailed: CMS_WORKERS_CACHE_PURGE_FAILED_NOTE,
} as const;


function formatEdgeHtmlPurgeMessage({
  deletedKeyCount,
  zonePurge,
}: {
  deletedKeyCount: number;
  zonePurge: EdgeHtmlZonePurgeOutcome;
}): string {
  const pageLabel = deletedKeyCount === 1 ? "page" : "pages";
  const deleted = `Deleted ${deletedKeyCount} stored ${pageLabel} from this data center's edge HTML cache`;

  switch (zonePurge) {
    case EDGE_HTML_ZONE_PURGE_OUTCOME.OK:
      return `${deleted}, and purged the stored pages in every other data center`;
    // Only a configured zone can fail, so the stored copies carry the zone-purged TTL.
    case EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED:
      return `${deleted}, but the zone purge failed: other data centers keep their old copies ` +
        `until they expire, within ${EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES} minutes`;
    case EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED:
      return `${deleted}. The zone purge is not configured, so other data centers keep their ` +
        `copies until they expire, within ${EDGE_HTML_CACHE_TTL_MINUTES} minutes`;
    case EDGE_HTML_ZONE_PURGE_OUTCOME.NONE:
      return deleted;
  }
}

// A failed purge is a partial result, not an error: the KV tags already dropped.
function toCmsInvalidationResult({
  message,
  presentation,
  outcome,
}: {
  message: string;
  presentation: CmsSystemActionPresentation;
  outcome: CmsCachePurgeOutcome;
}): AdminSystemActionResult {
  const notes: CmsPurgeFailureNote[] = [];

  if (outcome.zone === CMS_PURGE_STATUS.FAILED) {
    notes.push("cmsZoneFailed");
  }
  if (outcome.workersCache === CMS_PURGE_STATUS.FAILED) {
    notes.push("cmsWorkersFailed");
  }

  const feedback = { ...presentation, notes };
  if (notes.length === 0) {
    return { message, presentation: feedback };
  }

  return {
    message: [`${message}.`, ...notes.map((note) => CMS_PURGE_FAILURE_NOTES[note]), CMS_PURGE_RETRY_NOTE].join(" "),
    partial: true,
    presentation: feedback,
  };
}

function formatDeletedKeyMessage(deletedKeyCount: number): string {
  const keyLabel = deletedKeyCount === 1 ? "key" : "keys";
  return `Deleted ${deletedKeyCount} Vinext and Markdown cache ${keyLabel}`;
}

/** @aiPurpose Bind maintenance policy to cache, CMS and configuration providers. @aiUsage Construct per request; authorization remains with the guarded caller. */
export function createAdminSystemActions({ pageCache, workersCache, zoneCache, publicPages, edgeCache, cms }: AdminSystemDependencies): AdminSystemActions {
  return { purgeKvPageCaches, purgeEdgeHtmlCache, purgeWorkersCdnCache, purgeCloudflareCdnCache, rebuildSearchIndexes,
    clearSearchCache, clearCmsCache, getAvailability: getSystemActionAvailability, run: runAdminSystemAction };

  async function purgeKvPageCaches(): Promise<AdminPurgeCountResult> {

    // The two prefixes are independent key spaces; only the page loop inside each walk is sequential.
    const deletedPerPrefix = await Promise.all(
      PURGEABLE_KV_CACHE_PREFIXES.map((prefix) => pageCache.deleteByPrefix({ prefix })),
    );
    const deletedKeyCount = deletedPerPrefix.reduce((total, count) => total + count, 0);

    return {
      deletedKeyCount,
      message: formatDeletedKeyMessage(deletedKeyCount),
      presentation: { key: "kvPurged", params: { count: deletedKeyCount } },
    };
  }

  /**
   * Deletes the stored HTML pages in this data center. With a zone purge, the root prefix also clears
   * every stored page in every data center, so an operator can run it after a var or secret change.
   * A failed or unconfigured zone purge is a partial result, not an error: the local delete ran.
   */
  async function purgeEdgeHtmlCache(): Promise<AdminEdgeHtmlPurgeResult> {
    const pathnames = await publicPages.listPathnames();
    const { deletedCount: deletedKeyCount, zonePurge } = await edgeCache.purgePages({
      pathnames,
      subtreePathnames: [ROOT_PATHNAME],
    });

    return {
      deletedKeyCount,
      message: formatEdgeHtmlPurgeMessage({ deletedKeyCount, zonePurge }),
      presentation: { key: "edgePurged", params: { count: deletedKeyCount }, zonePurge },
      // Unconfigured warns too: other data centers keep serving their old copies until the TTL.
      partial:
        zonePurge === EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED ||
        zonePurge === EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED,
      zonePurge,
    };
  }

  async function purgeWorkersCdnCache(): Promise<AdminSystemActionResult> {
    if (!workersCache.isAvailable()) {
      throw systemActionError({
        code: "PRECONDITION_FAILED",
        message: "The Workers CDN purge is not available: the runtime offers no cache.purge here",
        presentation: { key: "Client.Admin.SystemFeedback.Errors.workersUnavailable" },
      });
    }

    const result = await workersCache.purgeEverything();

    if (!result.success) {
      const details = result.errors.map((error) => error.message).join("; ");
      throw systemActionError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Failed to purge Workers CDN cache: ${details || "Unknown purge error"}`,
        presentation: { key: "Client.Admin.SystemFeedback.Errors.workersFailed", details: details || undefined },
      });
    }

    return {
      message: "Purged Workers CDN cache",
      presentation: { key: "workersPurged" },
    };
  }

  async function getSystemActionAvailability(): Promise<AdminSystemActionAvailability> {
    return {
      purgeCloudflareCdnCache: await zoneCache.isConfigured(),
    };
  }

  /**
   * The runtime twin of the deploy workflow's purge step: `purge_everything` on the whole zone, so
   * every URL the Worker serves is dropped at every location. Workers Static Assets (`/_next/static/*`)
   * keep their own cache, which a zone purge does not reach.
   */
  async function purgeCloudflareCdnCache(): Promise<AdminSystemActionResult> {
    const config = await zoneCache.getConfig();
    if (!config) {
      throw systemActionError({ code: "PRECONDITION_FAILED", message: CLOUDFLARE_CDN_PURGE_MISSING_CONFIG_MESSAGE,
        presentation: { key: "Client.Admin.SystemFeedback.Errors.cloudflareUnconfigured" } });
    }
    try {
      const { purgeId } = await zoneCache.purgeEverything(config);

      return {
        message: purgeId
          ? `Purged the whole Cloudflare zone cache (purge ${purgeId})`
          : "Purged the whole Cloudflare zone cache",
        presentation: purgeId
          ? { key: "cloudflarePurgedWithId", params: { purgeId } }
          : { key: "cloudflarePurged" },
      };
    } catch (error) {
      // A `CloudflareApiError` message already joins the API's own `errors` entries.
      const details = error instanceof Error ? error.message : undefined;

      throw systemActionError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Failed to purge the Cloudflare CDN cache: ${details ?? "Unknown purge error"}`,
        presentation: { key: "Client.Admin.SystemFeedback.Errors.cloudflareFailed", details },
      });
    }
  }

  /**
   * Safe to repeat and safe to overlap: every rebuild chunk deletes its own entry ids in the same D1
   * batch that inserts them, so two concurrent rebuilds do the work twice but never duplicate a row.
   */
  async function rebuildSearchIndexes(
    collection: CollectionsUnion | undefined,
  ): Promise<AdminSystemActionResult> {
    cms.assertEnabled();
    const collections = collection ? [collection] : cms.searchableCollections();

    if (collections.length === 0) {
      throw systemActionError({
        code: "BAD_REQUEST",
        message: "No searchable collections are enabled",
        presentation: { key: "Client.Admin.SystemFeedback.Errors.noSearchableCollections" },
      });
    }

    if (collection && !cms.isSearchEnabled(collection)) {
      throw systemActionError({
        code: "BAD_REQUEST",
        message: "Search is not enabled for this collection",
        presentation: { key: "Client.Admin.SystemFeedback.Errors.searchDisabled" },
      });
    }

    await Promise.all(collections.map((entry) => cms.rebuildSearchIndex(entry)));
    const outcome = await cms.invalidateSearch(collection);

    return toCmsInvalidationResult({
      message: collection
        ? `Rebuilt search index for ${collection}`
        : "Rebuilt search indexes for all searchable collections",
      presentation: collection
        ? { key: "searchRebuiltCollection", params: { collection } }
        : { key: "searchRebuiltAll" },
      outcome,
    });
  }

  async function clearSearchCache(
    collection: CollectionsUnion | undefined,
  ): Promise<AdminSystemActionResult> {
    cms.assertEnabled();
    if (collection && !cms.isSearchEnabled(collection)) {
      throw systemActionError({
        code: "BAD_REQUEST",
        message: "Search is not enabled for this collection",
        presentation: { key: "Client.Admin.SystemFeedback.Errors.searchDisabled" },
      });
    }

    const outcome = await cms.invalidateSearch(collection);

    return toCmsInvalidationResult({
      message: collection
        ? `Cleared search cache for ${collection}`
        : "Cleared search cache for all collections",
      presentation: collection
        ? { key: "searchClearedCollection", params: { collection } }
        : { key: "searchClearedAll" },
      outcome,
    });
  }

  async function clearCmsCache(): Promise<AdminSystemActionResult> {
    cms.assertEnabled();
    return toCmsInvalidationResult({
      message: "Cleared CMS cache",
      presentation: { key: "cmsCleared" },
      outcome: await cms.invalidateAll(),
    });
  }

  /** One maintenance action per call; the discriminator is the schema's `type`. */
  async function runAdminSystemAction(
    input: SystemAction,
  ): Promise<AdminSystemActionResult> {
    switch (input.type) {
      case "rebuild-search-index":
        return rebuildSearchIndexes(input.collection);

      case "clear-search-cache":
        return clearSearchCache(input.collection);

      case "clear-cms-cache":
        return clearCmsCache();

      case "purge-vinext-kv-cache":
        return purgeKvPageCaches();

      case "purge-workers-cdn-cache":
        return purgeWorkersCdnCache();

      case "purge-edge-html-cache":
        return purgeEdgeHtmlCache();

      case "purge-cloudflare-cdn-cache":
        return purgeCloudflareCdnCache();
    }
  }
}
