import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { createCmsImageUploader, createCmsMediaService, type CmsImageUploader, type CmsMediaService, type CmsMediaObjects } from "@xsaas/saas-server/modules/cms/media/index.ts";
import { createCmsMediaTracker } from "@xsaas/saas-server/modules/cms/media/media-tracking.ts";
import { createCmsMediaRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { purgeWorkersCacheAfterWrite } from "@xsaas/saas-cloudflare/edge/index.ts";
import { createApplicationWorkersCachePurger } from "@xsaas/saas-cloudflare/composition/edge.ts";
import { createApplicationCmsCacheService } from "../cache";
import { createApplicationCmsSearchService } from "../search";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

export function createApplicationCmsImageUploader(): CmsImageUploader {
  return createCmsImageUploader({
    store: createCmsMediaRepo({ db: () => getDB() }),
    objects: createApplicationCmsMediaObjects(),
    randomId: createRandomId,
    now: () => new Date(),
  });
}
function createApplicationCmsMediaObjects(): CmsMediaObjects {
  return {
    isConfigured: () => Boolean(env.R2_BUCKET),
    async delete(key) { await env.R2_BUCKET.delete(key); },
    async put({ key, body, contentType, metadata }) { await env.R2_BUCKET.put(key, body, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" }, customMetadata: metadata }); },
  };
}
export function createApplicationCmsMediaService(): CmsMediaService {
  const store = createCmsMediaRepo({ db: () => getDB() });
  return createCmsMediaService({ store, objects: createApplicationCmsMediaObjects(), tracker: createCmsMediaTracker({ store }), assertCmsEnabled, cache: createApplicationCmsCacheService(), search: createApplicationCmsSearchService(), purgeWorkersCacheAfterWrite: ({ tags }) => purgeWorkersCacheAfterWrite({ purger: createApplicationWorkersCachePurger(), tags }) });
}
