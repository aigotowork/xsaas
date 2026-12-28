/** @aiPurpose Shared native span ancestry, resource classification and measurement primitives. */
import type { NativeSpan } from "./contracts.ts";

/** @aiPurpose Test native ancestry with a cycle guard. @aiUsage Use the trace-local span index; the ancestor itself is included. */
export function descendsFrom({ span, ancestor, trace }: { span: NativeSpan; ancestor: string; trace: Map<string, NativeSpan> }): boolean {
  const visited = new Set<string>();
  let current: NativeSpan | undefined = span;
  while (current && !visited.has(current.spanId)) {
    if (current.spanId === ancestor) {
      return true;
    }
    visited.add(current.spanId);
    current = current.parentSpanId ? trace.get(current.parentSpanId) : undefined;
  }
  return false;
}

/** @aiPurpose Classify actual native binding/operation spans. @aiUsage Count binding calls separately from app.operation executions. */
export function spanResource(span: NativeSpan): "d1" | "kv" | "r2" | "fetch" | "operation" | "other" {
  if (span.attributes["cloudflare.binding.type"] === "D1" || span.attributes["db.system.name"] === "cloudflare-d1" || /^d1_/.test(span.name)) {
    return "d1";
  }
  if (span.attributes["cloudflare.binding.type"] === "KV" || /^kv_/.test(span.name)) {
    return "kv";
  }
  if (span.attributes["cloudflare.binding.type"] === "R2" || /^r2_/.test(span.name)) {
    return "r2";
  }
  if (span.name === "fetch") {
    return "fetch";
  }
  return span.name === "app.operation" ? "operation" : "other";
}

/** @aiPurpose Preserve missing or invalid native timing as unknown. @aiUsage Duration is within this span clock, never across independent invocations. */
export function spanDuration(span: NativeSpan): number | null {
  return span.startMs !== null && span.endMs !== null && span.endMs >= span.startMs ? span.endMs - span.startMs : null;
}

/** @aiPurpose Read finite numeric native measurements without coercing private text. @aiUsage Missing metrics stay null. */
export function spanMetric({ span, key }: { span: NativeSpan | undefined; key: string }): number | null {
  const value = span?.attributes[key];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
