/** @aiPurpose Adapt the supplied page-cache namespace to bounded prefix deletion. */
import "server-only";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { AdminSystemDependencies } from "./ports";
import { systemActionError } from "./presentation";

const PAGE_CACHE_DELETE_BATCH_SIZE = 10;

/** @aiPurpose Keep page-cache cleanup inside the two explicitly allowed prefix walks. @aiUsage Missing bindings fail when invoked; construction performs no I/O. */
export function createKvPageCacheStore({ cache }: { cache: KVNamespace | undefined }): AdminSystemDependencies["pageCache"] {
  return { async deleteByPrefix({ prefix }) {
    if (!cache) {
      throw systemActionError({ code: "INTERNAL_SERVER_ERROR", message: "Vinext cache KV binding is unavailable",
        presentation: { key: "Client.Admin.SystemFeedback.Errors.kvUnavailable" } });
    }
    return deleteKvKeysByPrefix({ cache, prefix });
  } };
}

async function deleteKvKeysByPrefix({
  cache,
  prefix,
}: {
  cache: KVNamespace;
  prefix: string;
}): Promise<number> {
  let cursor: string | undefined;
  let deletedKeyCount = 0;

  do {
    const page = await cache.list({
      cursor,
      prefix,
    });

    await mapInBatches({ items: page.keys, batchSize: PAGE_CACHE_DELETE_BATCH_SIZE, fn: ({ name }) => cache.delete(name) });
    deletedKeyCount += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return deletedKeyCount;
}

