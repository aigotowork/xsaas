/** @aiPurpose Assemble the selected CMS service with native framework completion for Actions. */
import "server-only";

import { revalidatePath } from "next/cache";
import { createApplicationCmsService } from "@xsaas/saas-server/composition/cms/index.ts";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";

export function createFrameworkCmsService(): CmsService {
  return createApplicationCmsService({ revalidatePath: (path) => {
    try {
      revalidatePath(path);
    } catch (error) {
      // Navigation is already committed; failed framework completion must not invite replay.
      console.warn("CMS path revalidation failed", { path, error });
    }
  } });
}
