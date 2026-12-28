import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { createCmsService, createCmsAuthorService } from "@xsaas/saas-server/modules/cms/index.ts";
import { createCmsEntryRepo, createCmsVersionRepo, createCmsTagRepo, createCmsNavigationRepo, createCmsCacheRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createApplicationCmsCacheService, createApplicationCmsPathReader } from "./cache";
import { createApplicationCmsMediaService } from "./media/library";
import { createApplicationCmsTranslationService, createApplicationCmsIconService } from "./authoring/ai";
import { createApplicationCmsSearchService } from "./search";
import { createApplicationCmsPublishSchedule } from "./authoring/publishing";
import { createApplicationCmsEntryReader } from "./reads/entry";
import { createApplicationCmsTagReader } from "./reads/tag";
import * as navigationReads from "./reads/navigation";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import type { CmsDependencies } from "@xsaas/saas-server/modules/cms/contracts.ts";
export function createApplicationCmsService({ revalidatePath }: Pick<CmsDependencies, "revalidatePath">): CmsService {
  let database: ReturnType<typeof getDB> | undefined;
  const db = () => (database ??= getDB());
  const cacheService = createApplicationCmsCacheService();
  return createCmsService({
    enabled: CMS_ENABLED, now: () => new Date(), assertCmsEnabled,
    entryStore: createCmsEntryRepo({ db }), versionStore: createCmsVersionRepo({ db }), tagStore: createCmsTagRepo({ db }), navigationStore: createCmsNavigationRepo({ db }),
    entryReads: createApplicationCmsEntryReader(), tagReads: createApplicationCmsTagReader(), navigationReads, cache: cacheService, paths: createApplicationCmsPathReader(), search: createApplicationCmsSearchService(), translation: createApplicationCmsTranslationService(), icons: createApplicationCmsIconService(),
    schedule: createApplicationCmsPublishSchedule(), media: createApplicationCmsMediaService(),
    authors: createCmsAuthorService({ store: createCmsCacheRepo({ db }), cache: cacheService }),
    revalidatePath, randomId: createRandomId,
  });
}

/** HTTP completion belongs to the response and client query lifecycle. */
export function createApplicationHttpCmsService(): CmsService {
  return createApplicationCmsService({ revalidatePath: () => {} });
}
