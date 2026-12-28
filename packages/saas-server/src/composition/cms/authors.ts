import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCmsAuthorService, type CmsAuthorService } from "@xsaas/saas-server/modules/cms/authors/index.ts";
import { createCmsCacheRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createApplicationCmsCacheService } from "./cache";
export function createApplicationCmsAuthorService(): CmsAuthorService {
  return createCmsAuthorService({ store: createCmsCacheRepo({ db: () => getDB() }), cache: createApplicationCmsCacheService() });
}
