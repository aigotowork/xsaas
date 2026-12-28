/** @aiPurpose Stamp revocation and append audit before physically deleting a bounded D1 chunk. */
import "server-only";
import { and, inArray } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable } from "@xsaas/app/db/schema.ts";
import { toUnixSeconds } from "@xsaas/saas-cloudflare/database/d1-write.ts";
import { isDeadApiKey, LIVE_API_KEY_SQL } from "./liveness";
import { apiKeyEventStatement } from "./audit";
import type { ApiKeyDeletionRepo } from "./contracts";
/** @aiPurpose Bind atomic revoke/audit persistence. @aiUsage Supply at most the service chunk limit. */
export function createApiKeyDeletionRepo({ db }: { db: ReturnType<typeof getDB> }): ApiKeyDeletionRepo {
  return {
    async revokeAndDeleteChunk({ ids, onlyDeadAt, actor, now }) {
      const isDead = onlyDeadAt ? isDeadApiKey({ now: onlyDeadAt }) : undefined;
      const where = and(inArray(apiKeyTable.id, ids), isDead);
      const d1 = db.$client;
      const predicate = `id IN (${ids.map(() => "?").join(",")})${onlyDeadAt ? ` AND NOT (${LIVE_API_KEY_SQL})` : ""}`;
      const binds = [...ids, ...(onlyDeadAt ? [toUnixSeconds(onlyDeadAt)] : [])];
      await d1.batch([
        apiKeyEventStatement({ d1, actor, event: onlyDeadAt ? "expired" : "revoked",
          afterScopes: null, predicate: `${predicate} AND revokedAt IS NULL`, binds, occurredAt: now }),
        d1.prepare(`UPDATE api_key SET revokedAt = ?, updatedAt = ?, updateCounter = updateCounter + 1
          WHERE ${predicate}`)
          .bind(toUnixSeconds(now), toUnixSeconds(now), ...binds),
      ]);

      const deleted = await db
        .delete(apiKeyTable)
        .where(where)
        .returning({ keyHash: apiKeyTable.keyHash });

      return deleted;
    },
  };
}
