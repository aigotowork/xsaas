/** @aiPurpose Read bounded pending jobs and independent scheduler Queue diagnostics for administrators. */
import "server-only";
import { SCHEDULER_QUEUE_PREVIEW_LIMIT, type CloudflareQueuePreviewMessage, type QueuePreviewState, type QueueMetricsState, type SchedulerDiagnostics } from "./contracts";
import type { SchedulerDiagnosticsDependencies } from "./ports";

export function createSchedulerDiagnostics({ queueName, listJobs, metrics, missingPreviewConfig, preview, errorMessage }: SchedulerDiagnosticsDependencies): SchedulerDiagnostics {
  if (!queueName.trim()) {
    throw new Error("Scheduler queue name was not injected by the build.");
  }
  return { listScheduledJobsForAdmin: listJobs, getSchedulerQueueMetricsForAdmin, previewSchedulerQueueForAdmin };

  function decodeBase64Utf8(value: string): string | null {
    try {
      const bytes = Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch {
      return null;
    }
  }

  function parseMessageBody(message: CloudflareQueuePreviewMessage): {
    body: unknown;
    bodyText: string;
  } {
    const rawBody = message.body;
    const contentType = String(message.metadata?.["CF-Content-Type"] ?? "");
    const decodedBody = contentType === "json" || contentType === "bytes"
      ? decodeBase64Utf8(rawBody)
      : null;
    const bodyCandidates = [decodedBody, rawBody].filter((value): value is string => Boolean(value));

    for (const candidate of bodyCandidates) {
      try {
        const parsed = JSON.parse(candidate) as unknown;
        return {
          body: parsed,
          bodyText: JSON.stringify(parsed, null, 2),
        };
      } catch {
        // Keep trying fallbacks because Queue preview encodes bodies differently by content type.
      }
    }

    return {
      body: decodedBody ?? rawBody,
      bodyText: decodedBody ?? rawBody,
    };
  }

  async function getSchedulerQueueMetricsForAdmin(): Promise<QueueMetricsState> {
    if (!metrics) {
      return {
        status: "missing-binding",
        queueName,
        message: "SCHEDULER_QUEUE is not available in the Worker environment.",
      };
    }

    try {
      const result = await metrics();

      return {
        status: "ready",
        queueName,
        backlogBytes: result.backlogBytes,
        backlogCount: result.backlogCount,
        oldestMessageTimestamp: result.oldestMessageTimestamp ?? null,
      };
    } catch (error) {
      return {
        status: "error",
        queueName,
        message: error instanceof Error ? error.message : "Unable to load scheduler queue metrics.",
      };
    }
  }

  async function previewSchedulerQueueForAdmin(): Promise<QueuePreviewState> {
    if (missingPreviewConfig.length > 0) {
      return { status: "missing-config", queueName, missing: missingPreviewConfig };
    }

    try {
      const result = await preview({ queueName, limit: SCHEDULER_QUEUE_PREVIEW_LIMIT });

      if (!result) {
        return {
          status: "not-found",
          queueName,
          message: `No Cloudflare Queue named "${queueName}" was found for this account.`,
        };
      }

      return {
        status: "ready",
        queueId: result.queueId,
        queueName,
        messages: result.messages.map((message) => {
          const parsedBody = parseMessageBody(message);

          return {
            id: message.id,
            attempts: message.attempts,
            body: parsedBody.body,
            bodyText: parsedBody.bodyText,
            metadata: message.metadata ?? {},
            publishedAt: new Date(message.timestamp_ms),
          };
        }),
      };
    } catch (error) {
      return {
        status: "error",
        queueName,
        message: errorMessage({
          error,
          fallback: "Unable to preview Cloudflare Queue messages.",
        }),
      };
    }
  }
}

