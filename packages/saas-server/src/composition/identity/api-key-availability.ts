import "server-only";

import { cache } from "react";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import type { ApiKeyFeatureAvailability } from "@xsaas/saas-server/modules/api-keys/index.ts";

/** Presentation only: recovery reads remain available when admission is disabled or unavailable. */
export const getApplicationApiKeyFeatureAvailability = cache(async function getApplicationApiKeyFeatureAvailability(): Promise<ApiKeyFeatureAvailability> {
  return getRuntimeFeatures().then((features) => features.apiKeys.enabled ? "enabled" as const : "disabled" as const).catch(() => "unavailable" as const);
});

