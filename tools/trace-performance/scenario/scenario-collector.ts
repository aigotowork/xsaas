/** @aiPurpose Bounded readonly native Cloudflare telemetry collection with explicit auth and in-memory projection. */
import type { NativeTelemetry, TraceCapture } from "../contracts.ts";
import { SCENARIO_LIMITS } from "../scenario-contracts.ts";
import { adaptNativeTelemetry } from "../telemetry.ts";

const QUERY_TIMEOUT_MS = 25_000;

/** @aiPurpose Query native events and retain only the private canonical projection. @aiUsage Call only with exact collection authority; tests inject fetch. This neither discovers credentials nor asserts sample completeness. */
export async function collectScenarioTelemetry({ accountId, service, fromMs, toMs, token, limit = 1000, headSamplingRate = 0.1, fetchImpl = fetch }: {
  accountId: string; service: string; fromMs: number; toMs: number; token: string;
  limit?: number; headSamplingRate?: number; fetchImpl?: typeof fetch;
}): Promise<TraceCapture> {
  assertCollectionIdentity({ accountId, service, token });
  assertCollectionBounds({ fromMs, toMs, limit, headSamplingRate });
  try {
    const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/observability/telemetry/query`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ queryId: crypto.randomUUID(), view: "events", timeframe: { from: fromMs, to: toMs }, limit,
        parameters: { filters: [{ key: "$metadata.service", type: "string", operation: "eq", value: service }], filterCombination: "and", limit } }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Native telemetry read failed.");
    }
    const value = await boundedResponseJson(response);
    const native = projectCollectedNative(adaptNativeTelemetry(value));
    if (!native.spans.length) {
      native.issues.push("native_span_samples_absent");
    }
    if (native.issues.includes("native_query_failed")) {
      throw new Error("Native query failed.");
    }
    const queryStatus = native.queryStatus === "COMPLETED" ? "COMPLETED" : native.queryStatus === "STARTED" ? "STARTED" : "unknown";
    return { version: 1, collection: { queryStatus,
      truncated: native.truncated || native.eventCount >= limit || (native.reportedCount !== null && native.reportedCount > native.eventCount),
      headSamplingRate, eventLimit: limit }, samples: [], telemetry: native };
  } catch {
    throw new Error("Native scenario telemetry collection failed; private provider details omitted.");
  }
}

function assertCollectionIdentity({ accountId, service, token }: { accountId: string; service: string; token: string }): void {
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !/^[A-Za-z0-9_-]{1,128}$/.test(service) || !token || /[\r\n]/.test(token)) {
    throw new Error("Collection requires an explicit account/service/token, at most 15 minutes, 1–5000 events and a positive sampling rate.");
  }
}

function assertCollectionBounds({ fromMs, toMs, limit, headSamplingRate }: { fromMs: number; toMs: number; limit: number; headSamplingRate: number }): void {
  if (!Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || fromMs < 0 || toMs <= fromMs || toMs - fromMs > SCENARIO_LIMITS.windowMs ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > SCENARIO_LIMITS.events ||
    !Number.isFinite(headSamplingRate) || headSamplingRate <= 0 || headSamplingRate > 1) {
    throw new Error("Collection requires an explicit account/service/token, at most 15 minutes, 1–5000 events and a positive sampling rate.");
  }
}

async function boundedResponseJson(response: Response): Promise<unknown> {
  if (!response.body) {
    throw new Error("Native telemetry response has no body.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      bytes += chunk.value.byteLength;
      if (bytes > SCENARIO_LIMITS.fileBytes) {
        await reader.cancel();
        throw new Error("Native telemetry response exceeds the byte limit.");
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
}

function projectCollectedNative(native: NativeTelemetry): NativeTelemetry {
  const numericKeys = new Set(["db.operation.batch.size", "cloudflare.d1.response.sql_duration_ms", "cpu_time_ms", "wall_time_ms",
    "cloudflare.d1.response.rows_read", "cloudflare.d1.response.rows_written", "db.response.rows_read", "db.response.rows_written"]);
  const names = /^(app\.[A-Za-z0-9_.-]+|d1_[a-z_]+|kv_[a-z_]+|r2_[a-z_]+|GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|fetch|scheduled|queue|email|alarm|rpc|websocket|tail)$/;
  return { ...native,
    queryStatus: native.queryStatus === "COMPLETED" || native.queryStatus === "STARTED" ? native.queryStatus : "unknown",
    spans: native.spans.map((span) => ({ ...span, name: names.test(span.name) && span.name.length <= 128 ? span.name : "other",
      attributes: Object.fromEntries(Object.entries(span.attributes).filter(([key, value]) => {
        if (numericKeys.has(key)) {
          return typeof value === "number";
        }
        if (key === "app.operation.id") {
          return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(value);
        }
        return key === "url.path" || (typeof value === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(value));
      })),
    })),
  };
}
