import { expect, test, vi } from "vitest";
import { createCloudflareApiClient } from "@xsaas/saas-cloudflare/providers/index.ts";
import { createCloudflareSchedulerPreview } from "../adapters/cloudflare";
import { SCHEDULER_QUEUE_PREVIEW_LIMIT } from "../contracts";
vi.mock("server-only", () => ({}));

test("preview selects the configured queue and requests one bounded sample", async () => {
  const accountId = "fixture-account";
  const queueName = "fixture-scheduler";
  const queueId = "fixture-queue-id";
  const messages = [{ id: "message", attempts: 1, body: "body", timestamp_ms: 0 }];
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
    success: true, errors: [], messages: [],
    result: [{ queue_id: "unrelated", queue_name: "other" }, { queue_id: queueId, queue_name: queueName }],
    result_info: { total_pages: 1 },
  })).mockResolvedValueOnce(Response.json({ success: true, errors: [], messages: [], result: { messages } }));
  const preview = createCloudflareSchedulerPreview({
    accountId, createClient: () => createCloudflareApiClient({ apiToken: "fixture-token", fetcher }),
  });
  await expect(preview({ queueName, limit: SCHEDULER_QUEUE_PREVIEW_LIMIT })).resolves.toEqual({ queueId, messages });
  expect(fetcher).toHaveBeenCalledTimes(2);
  const request = fetcher.mock.calls[1]?.[0];
  expect(request).toBeInstanceOf(Request);
  if (!(request instanceof Request)) {
    throw new Error("Expected a Queue preview request");
  }
  expect(new URL(request.url).pathname).toBe(`/client/v4/accounts/${accountId}/queues/${queueId}/messages/preview`);
  expect(request.method).toBe("POST");
  await expect(request.json()).resolves.toEqual({ batch_size: SCHEDULER_QUEUE_PREVIEW_LIMIT });
});
