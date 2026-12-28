import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { createRetentionService, type RetentionService } from "@xsaas/saas-server/modules/maintenance/index.ts";
import { createRetentionRepo } from "@xsaas/saas-server/modules/maintenance/repository/index.ts";

/** Acquire adapters only inside the claimed retention task, never on Worker startup. */
export function createApplicationRetentionService(): RetentionService {
  return createRetentionService({
    repo: createRetentionRepo({ db: getDB() }),
    cmsEnabled: CMS_ENABLED,
    orphanObjects: env.R2_BUCKET ? { bucket: env.R2_BUCKET, kv: env.KV_STORE } : undefined,
    deleteDeadApiKeys: async ({ ids, now }) => {
      const { createApplicationApiKeyMaintenance } = await import("../identity/index");
      return createApplicationApiKeyMaintenance().deleteApiKeysByIds({ ids, onlyDeadAt: now });
    },
    pruneCmsEntryVersions: async (entryId) => {
      const { createApplicationCmsVersionHistory } = await import("../cms/authoring/history");
      return createApplicationCmsVersionHistory().pruneCmsEntryVersions(entryId);
    },
    purgeObjectCaches: async (keys) => {
      const { createApplicationWorkersCachePurger } = await import("@xsaas/saas-cloudflare/composition/edge.ts");
      return createApplicationWorkersCachePurger().purgeTags({ tags: keys.map((key) => CACHE_TAGS.cmsMedia(key)) });
    },
  });
}
