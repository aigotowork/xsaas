import "server-only";

import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

export function assertCmsEnabled(): void {
  if (!CMS_ENABLED) {
    throw new ActionError("PRECONDITION_FAILED", { key: "Client.Errors.cmsDisabled" });
  }
}
