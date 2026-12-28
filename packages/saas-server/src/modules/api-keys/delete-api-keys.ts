/** @aiPurpose Delete credentials in bounded chunks without skipping later chunks after failure. */
import "server-only";
import type { ApiKeyAuditActor } from "./audit-contracts";
import type { ApiKeyMaintenance } from "./contracts";
import type { ApiKeyDeletionRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
const DELETE_ID_CHUNK_SIZE = 50;

/** KV purges in flight at once. Each one costs a subrequest against the Worker's own budget. */
const CACHE_PURGE_BATCH_SIZE = 25;

/** @aiPurpose Bind trusted cleanup. @aiUsage Call only after authorization or from maintenance. */
export function createApiKeyMaintenance({ repo, now, deleteCache }: {
  repo: ApiKeyDeletionRepo; now: () => Date; deleteCache: (input: { keyHash: string }) => Promise<void>;
}): ApiKeyMaintenance {
  return { deleteApiKeysByIds };
  /**
   * Delete the named keys and drop their KV snapshots, chunk by chunk.
   *
   * Each chunk is stamped `revokedAt`, then deleted, then its snapshots are dropped. Stamp first
   * because a chunk the DELETE cannot take is then already dead, so the retention sweep — which
   * collects only revoked or expired rows — still comes back for it instead of leaving it live.
   *
   * Every chunk is attempted even after one throws, and the first failure is rethrown once the rest
   * are done. Snapshots follow the rows, because the row is what names the snapshot.
   *
   * Returns the number of rows that actually left D1, so a caller reporting a count to staff never
   * claims a chunk that failed.
   */
  async function deleteApiKeysByIds({
    ids,
    onlyDeadAt,
    actor = { actorKind: "system", actorId: null, reason: null },
  }: {
    ids: readonly string[];
    /**
     * Delete a key only while it is dead at this instant. Re-states inside both statements the rule
     * the retention sweep's own SELECT applied, so a key that came back to life survives.
     */
    onlyDeadAt?: Date | undefined;
    /** Derive user/admin actors at the authorized entry point; scheduler/cleanup defaults to system. */
    actor?: ApiKeyAuditActor;
  }): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }

    let deletedCount = 0;
    let failure: unknown;

    for (const batch of chunk({ items: ids, size: DELETE_ID_CHUNK_SIZE })) {
      try {
        const deleted = await repo.revokeAndDeleteChunk({ ids: batch, onlyDeadAt, actor, now: now() });

        deletedCount += deleted.length;

        await mapInBatches({
          items: deleted,
          batchSize: CACHE_PURGE_BATCH_SIZE,
          fn: ({ keyHash }) => deleteCache({ keyHash }).catch((error: unknown) => {
            console.error("API key legacy cache cleanup failed", error);
          }),
        });
      } catch (error) {
        failure ??= error;
      }
    }

    if (failure !== undefined) {
      throw new Error("API key chunk deletion failed", { cause: failure });
    }

    return deletedCount;
  }
}
