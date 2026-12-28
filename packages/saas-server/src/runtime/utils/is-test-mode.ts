import "server-only";

import { getServerConfig } from "@xsaas/app/config/server.ts";

export function isTestMode(): boolean {
  return getServerConfig().testMode;
}
