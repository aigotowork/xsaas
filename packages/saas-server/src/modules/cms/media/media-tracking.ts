import "server-only";

import type { CmsMediaTracker } from "../contracts";
import type { CmsMediaRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";

function extractMediaIdsFromContent(content: unknown): string[] {
  if (!content || typeof content !== "object") {
    return [];
  }

  const mediaIds = new Set<string>();

  function traverse(node: unknown) {
    if (!node || typeof node !== "object") {
      return;
    }

    const nodeObj = node as Record<string, unknown>;

    if (nodeObj.type === "image" && nodeObj.attrs && typeof nodeObj.attrs === "object") {
      const attrs = nodeObj.attrs as Record<string, unknown>;
      const src = attrs.src;

      if (typeof src === "string" && src.startsWith(CMS_IMAGES_API_ROUTE)) {
        // Extract the R2 key from the URL
        const r2Key = src.replace(`${CMS_IMAGES_API_ROUTE}/`, "");
        mediaIds.add(r2Key);
      }
    }

    // Recursively traverse content array
    if (Array.isArray(nodeObj.content)) {
      nodeObj.content.forEach(traverse);
    }
  }

  traverse(content);

  return Array.from(mediaIds);
}

export function createCmsMediaTracker({ store }: { store: Pick<CmsMediaRepo, "findMediaIds" | "clearRelationships" | "addRelationships"> }): CmsMediaTracker {
  async function syncEntryMediaRelationships({
    entryId,
    content,
    featuredImageId,
  }: {
    entryId: string;
    content: unknown;
    featuredImageId?: string | null;
  }): Promise<void> {

    // Extract bucket keys from content
    const bucketKeys = extractMediaIdsFromContent(content);

    const contentMediaIds = await store.findMediaIds({ bucketKeys });

    // Delete existing relationships for this entry
    await store.clearRelationships({ entryId });

    // Prepare relationships array
    const relationships: Array<{
      entryId: string;
      mediaId: string;
      position: number;
    }> = [];

    // Track which media IDs we've already added to avoid duplicates
    const addedMediaIds = new Set<string>();

    // Insert featured image FIRST with position -1
    if (featuredImageId) {
      relationships.push({
        entryId,
        mediaId: featuredImageId,
        position: -1,
      });
      addedMediaIds.add(featuredImageId);
    }

    // Then add content images with positions starting at 0
    // Skip media IDs that were already added (e.g., if featured image is also in content)
    contentMediaIds.forEach((mediaId, index) => {
      if (!addedMediaIds.has(mediaId)) {
        relationships.push({
          entryId,
          mediaId,
          position: index,
        });
        addedMediaIds.add(mediaId);
      }
    });

    // Create new relationships
    if (relationships.length > 0) {
      await store.addRelationships({ relationships });
    }
  }

  return { syncEntryMediaRelationships };
}
