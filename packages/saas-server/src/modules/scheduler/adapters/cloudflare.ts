import "server-only";
import { isCloudflareApiError, type CloudflareApiClient } from "@xsaas/saas-cloudflare/providers/index.ts";
import type { SchedulerDiagnosticsDependencies } from "../ports";
import type { CloudflareQueuePreviewMessage } from "../contracts";

export function createCloudflareSchedulerPreview({ accountId, createClient }: { accountId: string; createClient(): CloudflareApiClient }): SchedulerDiagnosticsDependencies["preview"] {
  return async ({ queueName, limit }) => {
    const client = createClient();
    for await (const queue of client.paginate<{ queue_id?: string; queue_name?: string }>({ path: `/accounts/${accountId}/queues` })) {
      if (queue.queue_name === queueName) {
        if (!queue.queue_id) {
          return null;
        }
        const response = await client.request<{ messages: CloudflareQueuePreviewMessage[] }, { batch_size: number }>({
          method: "POST", path: `/accounts/${accountId}/queues/${queue.queue_id}/messages/preview`, body: { batch_size: limit },
        });
        return { queueId: queue.queue_id, messages: response.result.messages };
      }
    }
    return null;
  };
}

export function schedulerDiagnosticsErrorMessage({ error, fallback }: { error: unknown; fallback: string }): string {
  if (isCloudflareApiError(error)) {
    if (error.errors.length > 0) {
      return error.errors.map((apiError) => `${apiError.code}: ${apiError.message}`).join("; ");
    }
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
