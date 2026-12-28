import { afterEach, describe, expect, test, vi } from "vitest";

import { createSchedulerDiagnostics } from "../admin";
import { SCHEDULER_QUEUE_PREVIEW_LIMIT } from "../contracts";
vi.mock("server-only", () => ({}));

const preview = vi.fn();
function createDiagnostics(missingPreviewConfig: string[] = []) {
  return createSchedulerDiagnostics({ queueName: "scheduler-queue", listJobs: async () => [],
    missingPreviewConfig, preview, errorMessage: ({ error, fallback }) => error instanceof Error ? error.message : fallback });
}

function encodeBase64(value: string): string {
  return btoa(value);
}

describe("scheduler admin queue preview", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("reports missing Cloudflare API configuration", async () => {

    await expect(createDiagnostics(["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"]).previewSchedulerQueueForAdmin()).resolves.toEqual({
      status: "missing-config",
      queueName: "scheduler-queue",
      missing: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
    });
    expect(preview).not.toHaveBeenCalled();
  });

  test("reports when the configured queue is not found", async () => {
    preview.mockResolvedValueOnce(null);

    await expect(createDiagnostics().previewSchedulerQueueForAdmin()).resolves.toMatchObject({
      status: "not-found",
      queueName: "scheduler-queue",
    });
  });

  test("decodes base64 JSON queue preview bodies", async () => {
    preview.mockResolvedValueOnce({ queueId: "queue-1",
        messages: [
          {
            id: "message-1",
            attempts: 2,
            body: encodeBase64(JSON.stringify({ type: "cms.publish-entry" })),
            metadata: { "CF-Content-Type": "json" },
            timestamp_ms: Date.parse("2026-05-29T10:00:00.000Z"),
          },
        ],
    });

    await expect(createDiagnostics().previewSchedulerQueueForAdmin()).resolves.toMatchObject({
      status: "ready",
      queueId: "queue-1",
      queueName: "scheduler-queue",
      messages: [
        {
          id: "message-1",
          attempts: 2,
          body: { type: "cms.publish-entry" },
          bodyText: "{\n  \"type\": \"cms.publish-entry\"\n}",
          metadata: { "CF-Content-Type": "json" },
          publishedAt: new Date("2026-05-29T10:00:00.000Z"),
        },
      ],
    });
    expect(preview).toHaveBeenCalledWith({ queueName: "scheduler-queue", limit: SCHEDULER_QUEUE_PREVIEW_LIMIT });
  });

  test("falls back to readable text for non-JSON queue preview bodies", async () => {
    preview.mockResolvedValueOnce({ queueId: "queue-1",
          messages: [
            {
              id: "message-1",
              attempts: 1,
              body: encodeBase64("not-json"),
              metadata: { "CF-Content-Type": "bytes" },
              timestamp_ms: Date.parse("2026-05-29T10:00:00.000Z"),
            },
          ],
    });

    const result = await createDiagnostics().previewSchedulerQueueForAdmin();

    expect(result).toMatchObject({
      status: "ready",
      messages: [
        {
          body: "not-json",
          bodyText: "not-json",
        },
      ],
    });
  });
});
