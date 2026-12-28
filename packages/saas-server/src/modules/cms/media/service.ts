import type { CmsEntryRef } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";
import type { JSONContent } from "@tiptap/core";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { EDGE_HTML_ZONE_PURGE_OUTCOME } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { WorkersCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { reportCmsCachePurge, selectCmsCachePurgeOutcome } from "../cache/cms-cache-purge-report";
import type { CmsCacheService, CmsMediaTracker } from "../contracts";
import type { CmsSearchService } from "../search/contracts";
import type { CmsMediaService, CmsMediaObjects } from "./contracts";
import type { CmsMediaRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
export function createCmsMediaService({ store, objects, tracker, assertCmsEnabled, cache, search, purgeWorkersCacheAfterWrite }: {
  store: CmsMediaRepo; objects: CmsMediaObjects; tracker: CmsMediaTracker; assertCmsEnabled(): void;
  cache: Pick<CmsCacheService, "invalidateCmsEntries">; search: Pick<CmsSearchService, "syncCmsEntrySearch">;
  purgeWorkersCacheAfterWrite(input: { tags: string[] }): Promise<WorkersCachePurgeOutcome>;
}): CmsMediaService {
  return {
    syncEntryMediaRelationships: tracker.syncEntryMediaRelationships,
    async listCmsMedia(input) {
      assertCmsEnabled();
      const { media, total } = await store.listMedia(input);
      return { media, pagination: { ...input, total, pages: Math.ceil(total / input.limit) } };
    },
    async listCmsMediaForPicker(input) { assertCmsEnabled(); return { media: await store.listPicker(input), page: input.page, limit: input.limit }; },
    async getCmsMediaDetails(input) {
      assertCmsEnabled();
      const media = await store.findMedia(input);
      if (!media) {
        throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.mediaNotFound" });
      }
      return { media, relatedEntries: await store.relatedEntries(input) };
    },
    async updateCmsMedia({ mediaId, ...fields }) {
      assertCmsEnabled();
      const updates = { ...fields, ...(fields.alt !== undefined && { alt: fields.alt || null }) };
      const media = await store.findMedia({ mediaId });
      if (!media) {
        throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.mediaNotFound" });
      }
      const updated = await store.updateMedia({ mediaId, fields: updates });
      if (updates.alt !== undefined || updates.width !== undefined || updates.height !== undefined) {
        const entries = await store.contentEntries({ mediaId });
        const entriesToInvalidate: CmsEntryRef[] = [];
        for (const entry of entries) {
          const content = entry.content;
          if (updateImageNodesInContent({ content, bucketKey: media.bucketKey, updates })) {
            await store.writeEntryContent({ id: entry.id, content });
            await search.syncCmsEntrySearch({ entryId: entry.id, collection: entry.collection, slug: entry.slug, title: entry.title, seoDescription: entry.seoDescription, content });
          }
          entriesToInvalidate.push({ collection: entry.collection, slug: entry.slug });
        }
        await cache.invalidateCmsEntries({ entries: entriesToInvalidate });
      }
      return { success: true, media: updated };
    },
    getCmsMediaByBucketKey(input) { assertCmsEnabled(); return store.byBucketKey(input); },
    async deleteCmsMedia(input) {
      assertCmsEnabled();
      if (!objects.isConfigured()) {
        throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Admin.Feedback.mediaStorageNotConfigured" });
      }
      const media = await store.findMedia(input);
      if (!media) {
        throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.mediaNotFound" });
      }
      const count = await store.countUsage(input);
      if (count > 0) {
        throw new ActionError("CONFLICT", { key: "Client.Admin.Feedback.mediaInUse", params: { count } });
      }
      // Durable row deletion precedes object cleanup; retention can collect an orphan after a failure.
      await store.deleteMedia(input);
      await objects.delete(media.bucketKey);
      const workersCachePurge = await purgeWorkersCacheAfterWrite({ tags: [CACHE_TAGS.cmsMedia(media.bucketKey)] });
      reportCmsCachePurge(selectCmsCachePurgeOutcome({ zonePurge: EDGE_HTML_ZONE_PURGE_OUTCOME.NONE, workersCachePurge }));
      return { success: true };
    },
  };
}
function updateImageNodesInContent({ content, bucketKey, updates }: { content: JSONContent; bucketKey: string; updates: { alt?: string | null; title?: string | null; width?: number; height?: number } }): boolean {
  if (!content) {
    return false;
  }

  let hasChanges = false;

  // Match both full API URLs and bucket keys
  const srcPath = content.type === "image" ? content.attrs?.src as string | undefined : undefined;

  if (content.attrs && srcPath?.includes(bucketKey)) {
    hasChanges = applyImageAttributeUpdates({ attrs: content.attrs, updates });
  }

  if (Array.isArray(content.content)) {
    for (const child of content.content) {
      if (updateImageNodesInContent({ content: child, bucketKey, updates })) {
        hasChanges = true;
      }
    }
  }

  return hasChanges;
}

function applyImageAttributeUpdates({
  attrs,
  updates,
}: {
  attrs: Record<string, unknown>;
  updates: { alt?: string | null; width?: number; height?: number };
}): boolean {
  if (updates.alt !== undefined) {
    attrs.alt = updates.alt;
    attrs.title = updates.alt; // Title typically matches alt
  }

  if (updates.width !== undefined) {
    attrs.width = updates.width;
  }

  if (updates.height !== undefined) {
    attrs.height = updates.height;
  }

  return updates.alt !== undefined || updates.width !== undefined || updates.height !== undefined;
}

