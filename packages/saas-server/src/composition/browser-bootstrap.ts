/** @aiPurpose Supply native private bootstrap capabilities after HTTP admission. */
import "server-only";

import type { BootstrapContext } from "@xsaas/saas-server/runtime/http/browser/bootstrap.ts";
import { getPublicConfig } from "@xsaas/app/config/flags.ts";
import { touchUserLastActiveAt } from "@xsaas/saas-server/composition/identity/user-activity.ts";

export function createApplicationBrowserBootstrapContext(): Omit<BootstrapContext, "operation"> {
  return { getPublicConfig, touchUserLastActiveAt };
}
