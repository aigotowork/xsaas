/** @aiPurpose Project native Cloudflare telemetry into a privacy-limited numeric and structural contract. */
import type { NativeInvocation, NativeSpan, NativeTelemetry } from "./contracts.ts";

const ATTRIBUTE_KEYS = [
  "http.request.method", "app.operation.id", "cloudflare.binding.type", "db.system.name",
  "db.operation.batch.size", "cloudflare.d1.response.sql_duration_ms", "cloudflare.colo",
  "cloudflare.d1.response.served_by_colo", "cpu_time_ms", "wall_time_ms", "cloudflare.ray_id",
  "cloudflare.d1.response.rows_read", "cloudflare.d1.response.rows_written",
  "db.response.rows_read", "db.response.rows_written",
] as const;
const COLO_KEYS = new Set(["cloudflare.colo", "cloudflare.d1.response.served_by_colo"]);

/**
 * @aiPurpose Accept native API result/envelope or canonical telemetry without retaining arbitrary payloads.
 * @aiUsage Pass the returned value to auditTracePerformance or retain privately with coverage metadata.
 */
export function adaptNativeTelemetry(input: unknown): NativeTelemetry {
  const value = record(input);
  if (value.format === "trace-performance-native-v1") {
    return adaptCanonical(value);
  }
  const result = record(value.result ?? value);
  const eventContainer = record(result.events);
  const events = Array.isArray(result.events) ? result.events : eventContainer.events;
  if (!Array.isArray(events)) {
    throw new Error("Expected native telemetry events.events or canonical telemetry.");
  }
  const issues: string[] = [];
  if (value.success === false) {
    issues.push("native_query_failed");
  }
  const report: NativeTelemetry = {
    format: "trace-performance-native-v1",
    queryStatus: stringOrNull(record(result.run).status ?? result.queryStatus),
    truncated: result.truncated === true || eventContainer.truncated === true,
    eventCount: events.length,
    reportedCount: numberOrNull(eventContainer.count),
    issues,
    spans: [], invocations: [],
  };
  // Invocation expansion may repeat event records; deduplication belongs to the evaluator.
  const expanded = expandInvocations(result.invocations);
  for (const event of [...events, ...expanded]) {
    appendNativeEvent({ event, report });
  }
  report.issues = [...new Set(issues)];
  return report;
}

/** @aiPurpose Normalize only valid CF-Ray header identities. @aiUsage Compare this value with response Ray headers; never use native requestId as a substitute. */
export function normalizeCfRay(value: unknown): string | null {
  return typeof value === "string" && /^[a-f0-9]{16}(?:-[a-z]{3})?$/i.test(value) ? value.split("-")[0].toLowerCase() : null;
}

function appendNativeEvent({ event, report }: { event: unknown; report: NativeTelemetry }): void {
  const row = record(event);
  const metadata = record(row.$metadata ?? row.metadata);
  const source = parseSource(row.source ?? row.span);
  const workers = record(row.$workers ?? row.worker);
  if (metadata.type === "span") {
    const span = projectNativeSpan({ metadata, source });
    if (span) {
      report.spans.push(span);
    } else {
      report.issues.push("span_identity_missing");
    }
    return;
  }
  if (metadata.type === "cf-worker-event" || metadata.type === "cf-worker") {
    const invocation = projectWorkerInvocation({ metadata, workers });
    if (invocation) {
      report.invocations.push(invocation);
    } else {
      report.issues.push("invocation_identity_missing");
    }
  }
}

function projectNativeSpan({ metadata, source }: { metadata: Record<string, unknown>; source: Record<string, unknown> }): NativeSpan | null {
  const traceId = stringOrNull(metadata.traceId ?? source.traceId);
  const spanId = stringOrNull(metadata.spanId ?? source.spanId);
  const name = stringOrNull(metadata.spanName ?? source.name);
  if (!traceId || !spanId || !name) {
    return null;
  }
  return {
    traceId, spanId, name,
    parentSpanId: stringOrNull(metadata.parentSpanId ?? source.parentSpanId),
    requestId: stringOrNull(metadata.requestId),
    startMs: numberOrNull(metadata.startTime ?? source.startTime),
    endMs: numberOrNull(metadata.endTime ?? source.endTime),
    attributes: projectAttributes(source),
  };
}

function projectWorkerInvocation({ metadata, workers }: { metadata: Record<string, unknown>; workers: Record<string, unknown> }): NativeInvocation | null {
  const traceId = stringOrNull(metadata.traceId);
  const requestId = stringOrNull(metadata.requestId ?? workers.requestId);
  if (!traceId || !requestId) {
    return null;
  }
  const request = record(record(workers.event).request);
  return {
    traceId, requestId,
    method: stringOrNull(request.method ?? workers.method), pathname: pathname(request.url ?? workers.requestPath),
    cpuMs: numberOrNull(workers.cpuTimeMs), wallMs: numberOrNull(workers.wallTimeMs),
    ingressColo: colo(record(request.cf).colo ?? workers.ingress),
    rayId: normalizeCfRay(record(request.headers)["cf-ray"] ?? workers.ray), truncated: workers.truncated === true,
  };
}

function expandInvocations(value: unknown): unknown[] {
  return Array.isArray(value) ? value : Object.values(record(value)).flatMap((rows) => Array.isArray(rows) ? rows : []);
}

function adaptCanonical(value: Record<string, unknown>): NativeTelemetry {
  if (!Array.isArray(value.spans) || !Array.isArray(value.invocations)) {
    throw new Error("Expected canonical spans and invocations arrays.");
  }
  const events = [
    ...value.spans.map((entry) => {
      const span = record(entry);
      return { $metadata: {
        type: "span", traceId: span.traceId, spanId: span.spanId, parentSpanId: span.parentSpanId,
        requestId: span.requestId, spanName: span.name, startTime: span.startMs, endTime: span.endMs,
      }, source: span.attributes };
    }),
    ...value.invocations.map((entry) => {
      const invocation = record(entry);
      return { $metadata: { type: "cf-worker-event", traceId: invocation.traceId, requestId: invocation.requestId },
        worker: { method: invocation.method, requestPath: invocation.pathname, cpuTimeMs: invocation.cpuMs,
          wallTimeMs: invocation.wallMs, ingress: invocation.ingressColo, ray: invocation.rayId, truncated: invocation.truncated } };
    }),
  ];
  const adapted = adaptNativeTelemetry({ events, queryStatus: value.queryStatus, truncated: value.truncated });
  return { ...adapted,
    eventCount: numberOrNull(value.eventCount) ?? events.length,
    reportedCount: numberOrNull(value.reportedCount),
    issues: [...adapted.issues, ...(Array.isArray(value.issues) && value.issues.length ? ["canonical_source_incomplete"] : [])],
  };
}

function projectAttributes(source: Record<string, unknown>): NativeSpan["attributes"] {
  const attributes: NativeSpan["attributes"] = {};
  for (const key of ATTRIBUTE_KEYS) {
    const value = attribute({ source, key });
    if (key === "cloudflare.ray_id") {
      const ray = normalizeCfRay(value);
      if (ray) {
        attributes[key] = ray;
      }
    } else if (COLO_KEYS.has(key)) {
      const code = colo(value);
      if (code) {
        attributes[key] = code;
      }
    } else if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      attributes[key] = value;
    } else if (typeof value === "string") {
      attributes[key] = value;
    }
  }
  const path = pathname(attribute({ source, key: "url.path" }));
  if (path) {
    attributes["url.path"] = path;
  }
  return attributes;
}

function attribute({ source, key }: { source: Record<string, unknown>; key: string }): unknown {
  if (Object.hasOwn(source, key)) {
    return source[key];
  }
  let value: unknown = source;
  for (const part of key.split(".")) {
    value = record(value)[part];
  }
  return value;
}

function parseSource(value: unknown): Record<string, unknown> {
  if (typeof value !== "string") {
    return record(value);
  }
  try {
    return record(JSON.parse(value));
  } catch {
    // Native log strings are not spans and must never become diagnostics.
    return {};
  }
}

function pathname(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  try {
    return new URL(value, "https://telemetry.invalid").pathname;
  } catch {
    return null;
  }
}

function colo(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
