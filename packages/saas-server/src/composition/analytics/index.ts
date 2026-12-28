/** @aiPurpose Compose one lazy analytics service, committed fact producer and trusted request reader per request or task. */
import "server-only";
import { parseCookies } from "better-auth/cookies";
import { readRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { ANALYTICS_CONTEXT_COOKIE } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import type { ApplicationAnalytics } from "./contracts";
import { createAnalyticsRequestAttribution } from "./request-attribution";
import { createApplicationAnalyticsService } from "./service";

/** @aiPurpose Supply concrete adapters without acquiring a database session during construction. @aiUsage One instance per request/task; share its request, accountWorkspace and service capabilities. */
export function createApplicationAnalytics(): ApplicationAnalytics {
  const analytics = createApplicationAnalyticsService();
  return {
    ...analytics,
    request: createAnalyticsRequestAttribution({
      contexts: analytics.contexts,
      readCookie: async () => parseCookies((await readRequestTransportHeaders()).get("cookie") ?? "").get(ANALYTICS_CONTEXT_COOKIE) ?? null,
      readActionSession: async () => {
        const { getCurrentSession } = await import("@xsaas/saas-server/composition/identity/current-session.ts");
        return getCurrentSession();
      },
    }),
  };
}
