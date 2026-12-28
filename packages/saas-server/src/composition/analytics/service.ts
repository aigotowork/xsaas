/** @aiPurpose Compose lazy analytics and committed fact producers independently of browser identity. */
import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createRandomId, hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createAnalyticsRepo, type AnalyticsRepo } from "@xsaas/saas-server/modules/analytics/repository/index.ts";
import { createAnalyticsService, createAnalyticsQueue, createMeasurementProtocolTransport } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import { createAccountWorkspaceAnalytics } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/index.ts";
import type { ApplicationAnalyticsService } from "./contracts";

/** @aiPurpose Supply concrete adapters without acquiring a database session during construction. @aiUsage One instance per request/task; share its store across attribution and fact projection. */
export function createApplicationAnalyticsService(): ApplicationAnalyticsService {
  let repo: AnalyticsRepo | undefined;
  const analytics = createAnalyticsService({
    get repo() {
      // Acquisition stays inside each operation's failure boundary; retain one primary session per instance.
      return repo ??= createAnalyticsRepo({ db: getDB() });
    },
    queue: createAnalyticsQueue({ queue: env.SCHEDULER_QUEUE, now: Date.now }),
    transport: createMeasurementProtocolTransport({ request: fetch }),
    config: () => getServerConfig().analytics,
    now: Date.now,
    randomId: createRandomId,
    hashToken,
  });
  return {
    ...analytics,
    accountWorkspace: createAccountWorkspaceAnalytics({
      events: analytics.events, contexts: analytics.contexts, now: Date.now, randomId: createRandomId,
    }),
  };
}
