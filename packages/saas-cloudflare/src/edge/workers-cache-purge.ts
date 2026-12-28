import "server-only";

import { CACHE_TAG_MAX_LENGTH, ZONE_PURGE_TAGS_PER_REQUEST } from "@xsaas/app/config/constants.ts";
import { WORKERS_CACHE_PURGE_OUTCOME, type WorkersCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";
import { recordSpanException, withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";
import type { WorkersCacheAdministration, WorkersCachePurgeAdapter } from "./contracts";

const PURGE_SPAN_NAME = "app.cms.cdn_purge";
const OUTCOME_ATTRIBUTE = "app.cms.outcome";
const TAG_COUNT_ATTRIBUTE = "app.cms.tag_count";

/** Construction performs no I/O; the application chooses the runtime purge adapter. */
export function createWorkersCachePurger({ purge }: WorkersCachePurgeAdapter): WorkersCacheAdministration {
  return {
    isAvailable: () => purge !== null,
    purgeTags: async ({ tags }) => {
      try {
        return await purgeWorkersCacheTags({ tags, purge });
      } catch (error) {
        console.error("Workers Caching purge could not run", error);
        return WORKERS_CACHE_PURGE_OUTCOME.FAILED;
      }
    },
    purgeEverything: async () => {
      if (!purge) {
        throw new Error("The Workers CDN purge is not available: the runtime offers no cache.purge here");
      }
      return purge({ purgeEverything: true });
    },
  };
}

/**
 * Purges the Workers Caching entries that carry any of `tags`, which `revalidateCacheTag` never
 * reaches. A purge reaches only the cache of its own entrypoint (see `docs/runtime/edge-caching.md`). Never
 * throws. Returns `failed` when a tag was not purged, so a caller can tell the user a copy stays.
 */
async function purgeWorkersCacheTags({
  tags,
  purge,
}: WorkersCachePurgeAdapter & {
  tags: readonly string[];
}): Promise<WorkersCachePurgeOutcome> {
  const uniqueTags = Array.from(new Set(tags.filter((tag) => tag.length > 0)));
  const purgeableTags = uniqueTags.filter((tag) => tag.length <= CACHE_TAG_MAX_LENGTH);
  const droppedTags = purgeableTags.length < uniqueTags.length;

  // One over-long tag would make Cloudflare refuse its whole chunk.
  if (droppedTags) {
    console.error("Workers Caching purge dropped over-long tags", {
      count: uniqueTags.length - purgeableTags.length,
    });
  }

  if (purgeableTags.length === 0) {
    return droppedTags ? WORKERS_CACHE_PURGE_OUTCOME.FAILED : WORKERS_CACHE_PURGE_OUTCOME.OK;
  }

  const outcome = await withSpan({
    name: PURGE_SPAN_NAME,
    run: async (span) => {
      span.setAttribute(TAG_COUNT_ATTRIBUTE, purgeableTags.length);

      let outcome: WorkersCachePurgeOutcome;
      try {
        outcome = purge
          ? await runCachePurge({ tags: purgeableTags, span, purge })
          : WORKERS_CACHE_PURGE_OUTCOME.SKIPPED_UNAVAILABLE;
      } catch (error) {
        // A failed purge leaves the entries to their TTL; it must never fail the write before it.
        console.error("Workers Caching purge failed", error);
        recordSpanException({ span, error });
        outcome = WORKERS_CACHE_PURGE_OUTCOME.FAILED;
      }

      span.setAttribute(OUTCOME_ATTRIBUTE, outcome);

      return outcome;
    },
  });

  return droppedTags ? WORKERS_CACHE_PURGE_OUTCOME.FAILED : outcome;
}

async function runCachePurge({
  tags,
  span,
  purge,
}: {
  tags: string[];
  span: Span;
  purge: NonNullable<WorkersCachePurgeAdapter["purge"]>;
}): Promise<WorkersCachePurgeOutcome> {
  let failed = false;

  // Sequential, because the tag list of a full CMS clear grows with the entry count. A throw must
  // not stop the loop, because each chunk that it skips stays cached until its edge copy expires.
  for (const tagChunk of chunk({ items: tags, size: ZONE_PURGE_TAGS_PER_REQUEST })) {
    try {
      const result = await purge({ tags: tagChunk });

      if (!result.success) {
        failed = true;
        console.error("Workers Caching purge refused", result.errors);
      }
    } catch (error) {
      failed = true;
      console.error("Workers Caching purge chunk failed", error);
      recordSpanException({ span, error });
    }
  }

  return failed ? WORKERS_CACHE_PURGE_OUTCOME.FAILED : WORKERS_CACHE_PURGE_OUTCOME.OK;
}
