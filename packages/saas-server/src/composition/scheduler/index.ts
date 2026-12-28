import "server-only";
import { env } from "cloudflare:workers";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createCloudflareApiClient } from "@xsaas/saas-cloudflare/providers/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createSchedulerRepo } from "@xsaas/saas-server/modules/scheduler/repository/index.ts";
import { createSchedulerService, createSchedulerDiagnostics, createCloudflareSchedulerPreview, schedulerDiagnosticsErrorMessage, type SchedulerService, type SchedulerDiagnostics } from "@xsaas/saas-server/modules/scheduler/index.ts";

declare const __SCHEDULER_QUEUE_NAME__: string;

/** Trusted domain producers receive only their required schedule/enqueue methods. */
export function createApplicationSchedulerService(): SchedulerService {
  return createSchedulerService({ repo: createSchedulerRepo({ db: getDB() }), queue: env.SCHEDULER_QUEUE,
    now: () => new Date(), createDedupeKey: createRandomId });
}

/** The authenticated admin entry owns authorization; these adapters perform no user lookup. */
export function createApplicationSchedulerDiagnostics(): SchedulerDiagnostics {
  const { accountId, apiToken } = getServerConfig().cloudflare;
  const queue = env.SCHEDULER_QUEUE;
  return createSchedulerDiagnostics({
    queueName: __SCHEDULER_QUEUE_NAME__.trim(),
    listJobs: createSchedulerRepo({ db: getDB() }).listScheduledJobs,
    metrics: queue ? () => queue.metrics() : undefined,
    missingPreviewConfig: [accountId ? null : "CLOUDFLARE_ACCOUNT_ID", apiToken ? null : "CLOUDFLARE_API_TOKEN"].filter((key): key is string => key !== null),
    preview: async (input) => {
      if (!accountId || !apiToken) {
        throw new Error("Cloudflare Queue preview requires an account ID and API token.");
      }
      return createCloudflareSchedulerPreview({ accountId, createClient: () => createCloudflareApiClient({ apiToken, fetcher: fetch }) })(input);
    },
    errorMessage: schedulerDiagnosticsErrorMessage,
  });
}
