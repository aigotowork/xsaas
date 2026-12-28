import "server-only";
import { and, count, gt, inArray, isNull, lt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, cmsEntryVersionTable, cmsMediaTable, teamInvitationTable } from "@xsaas/app/db/schema.ts";
import { CMS_ENTRY_VERSION_HISTORY_LIMIT } from "@xsaas/app/config/constants.ts";
import { CMS_VERSION_BACKLOG_PAGE_SIZE, RETENTION_DELETE_BATCH_SIZE, RETENTION_SWEEP_PAGE_SIZE } from "@xsaas/saas-server/runtime/policy/retention.ts";
import { isDeadApiKey } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";
import type { RetentionRepo } from "./contracts";

export function createRetentionRepo({ db }: { db: ReturnType<typeof getDB> }): RetentionRepo {
  return {
    findDeadApiKeys: async ({ now }) => {
      const rows = await db.select({ id: apiKeyTable.id }).from(apiKeyTable)
        .where(isDeadApiKey({ now })).limit(RETENTION_SWEEP_PAGE_SIZE);
      return rows.map((row) => row.id);
    },
    purgeExpiredTeamInvitations: async ({ now }) => {
      const isDeadPending = and(isNull(teamInvitationTable.acceptedAt), lt(teamInvitationTable.expiresAt, now));
      const candidates = await db.select({ id: teamInvitationTable.id }).from(teamInvitationTable)
        .where(isDeadPending).limit(RETENTION_SWEEP_PAGE_SIZE);
      let deletedCount = 0;
      // Recheck liveness in each DELETE; an accepted invitation always survives the sweep.
      for (const batch of chunk({ items: candidates, size: RETENTION_DELETE_BATCH_SIZE })) {
        const deleted = await db.delete(teamInvitationTable)
          .where(and(inArray(teamInvitationTable.id, batch.map((row) => row.id)), isDeadPending))
          .returning({ id: teamInvitationTable.id });
        deletedCount += deleted.length;
      }
      return deletedCount;
    },
    findCmsVersionBacklog: () => db.select({ entryId: cmsEntryVersionTable.entryId }).from(cmsEntryVersionTable)
      .groupBy(cmsEntryVersionTable.entryId).having(gt(count(), CMS_ENTRY_VERSION_HISTORY_LIMIT))
      .limit(CMS_VERSION_BACKLOG_PAGE_SIZE),
    findReferencedObjectKeys: async (keys) => {
      const rows = await db.select({ bucketKey: cmsMediaTable.bucketKey }).from(cmsMediaTable)
        .where(inArray(cmsMediaTable.bucketKey, keys));
      return rows.map((row) => row.bucketKey);
    },
  };
}
