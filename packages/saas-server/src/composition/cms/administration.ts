import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCmsAdministration } from "@xsaas/saas-server/modules/cms/administration.ts";
import type { CmsAdministration } from "@xsaas/saas-server/modules/cms/index.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/configuration/index.ts";
import { createCmsAdminRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { createApplicationCmsPublishingService } from "./authoring/publishing";
export function createApplicationCmsAdministration(): CmsAdministration {
  return createCmsAdministration({ store: createCmsAdminRepo({ db: () => getDB() }), publishing: createApplicationCmsPublishingService(), assertCmsEnabled });
}
