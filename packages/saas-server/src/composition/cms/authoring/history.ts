import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCmsVersionHistory, type CmsVersionHistory } from "@xsaas/saas-server/modules/cms/publishing/index.ts";
import { createCmsVersionRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
export function createApplicationCmsVersionHistory(): CmsVersionHistory {
  return createCmsVersionHistory({ store: createCmsVersionRepo({ db: () => getDB() }) });
}
