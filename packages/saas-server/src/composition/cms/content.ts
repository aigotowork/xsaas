import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCmsContentReader, type CmsContentReader } from "@xsaas/saas-server/modules/cms/content/index.ts";
import { createCmsContentRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { getCmsEntryById } from "./reads/entry";
import { getCmsNavigationRedirectByPath } from "./reads/navigation";
import { createApplicationCmsSearchService } from "./search";
export function createApplicationCmsContentReader(): CmsContentReader {
  return createCmsContentReader({ store: createCmsContentRepo({ db: () => getDB() }), entries: { getCmsEntryById }, navigation: { getCmsNavigationRedirectByPath }, search: createApplicationCmsSearchService() });
}
