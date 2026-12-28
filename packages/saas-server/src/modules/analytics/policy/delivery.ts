/** @aiPurpose Defines bounded local delivery state and pure retry, identity and MP mapping rules. */
import { ANALYTICS_LIMITS, type AnalyticsBrowserContext, type AnalyticsEvent, type AnalyticsSourceSurface } from "../contracts";
import { selectAnalyticsSessionId } from "../catalog/eligibility";
import { ANALYTICS_DELIVERY_STATES, type AnalyticsDeliveryState } from "../model/index";

export const ANALYTICS_DELIVERY = {
  maxAttempts: 6,
  claimMs: 60_000,
  timeoutMs: 10_000,
  retryBaseMs: 60_000,
  retryMaxMs: 60 * 60_000,
  pageSize: 50,
  payloadBytes: 64 * 1024,
  sourceKeyLength: 256,
  diagnosticsMs: 7 * 24 * 60 * 60_000,
  receiptMs: 30 * 24 * 60 * 60_000,
  dispatchMs: 5 * 60_000,
  mappingVersion: 1,
} as const;

export const ANALYTICS_ACTIVE_DELIVERY_STATES = ["pending", "retry", "unknown"] as const;
export { ANALYTICS_DELIVERY_STATES };
export type { AnalyticsDeliveryState };

/** @aiUsage An expired lease is uncertain; exhausting retries cannot resolve that remote outcome. */
export function selectAnalyticsRetry({ attempts, occurredAt, now, unknown }: {
  attempts: number; occurredAt: number; now: number; unknown: boolean;
}): { state: AnalyticsDeliveryState; reason: string; nextAttemptAt: number | null } {
  const deadline = occurredAt + ANALYTICS_LIMITS.eventAgeMs;
  if (now >= deadline) {
    return { state: unknown ? "unknown" : "expired", reason: "expired_event", nextAttemptAt: null };
  }
  if (attempts >= ANALYTICS_DELIVERY.maxAttempts) {
    return { state: unknown ? "unknown" : "skipped", reason: "attempts_exhausted", nextAttemptAt: null };
  }
  const nextAttemptAt = now + Math.min(ANALYTICS_DELIVERY.retryMaxMs, ANALYTICS_DELIVERY.retryBaseMs * 2 ** Math.max(0, attempts - 1));
  if (nextAttemptAt >= deadline) {
    return { state: unknown ? "unknown" : "expired", reason: "retry_window_elapsed", nextAttemptAt: null };
  }
  return { state: unknown ? "unknown" : "retry", reason: unknown ? "transport_unknown" : "transport_retry", nextAttemptAt };
}

/** @aiUsage HTTP acceptance is a transport observation, never evidence of GA report ingestion. */
export function classifyAnalyticsResponse(status: number): "accepted" | "retry" | "unknown" | "permanent-schema-error" | "permanent" {
  if (status >= 200 && status < 300) {
    return "accepted";
  }
  if (status === 429) {
    return "retry";
  }
  if (status === 408 || status >= 500) {
    return "unknown";
  }
  if (status === 400 || status === 422) {
    return "permanent-schema-error";
  }
  return "permanent";
}

/** @aiUsage Only trusted successful authentication may adopt a previously anonymous context. */
export function selectAnalyticsAccountBinding({ currentUserId, targetUserId, revokedAt, expiresAt, now }: {
  currentUserId: string | null; targetUserId: string; revokedAt: number | null; expiresAt: number; now: number;
}): "bind" | "already-bound" | "refuse" {
  if (!targetUserId || revokedAt !== null || expiresAt <= now) {
    return "refuse";
  }
  if (currentUserId === targetUserId) {
    return "already-bound";
  }
  return currentUserId === null ? "bind" : "refuse";
}

/** @aiUsage A fresh token may replace a prior cookie only after the prior capability is revoked. */
export function selectAnalyticsContextReplacement({ previousToken, nextToken }: {
  previousToken: string | null; nextToken: string;
}): "retain" | "revoke-previous" {
  return previousToken && previousToken !== nextToken ? "revoke-previous" : "retain";
}

/** @aiUsage Map a validated event after eligibility; preserve original time and transaction identity on replay. */
export function createMeasurementPayload({ event, context, occurredAt, sourceSurface, now }: {
  event: AnalyticsEvent; context: AnalyticsBrowserContext; occurredAt: number; sourceSurface: AnalyticsSourceSurface; now: number;
}) {
  const selectedSession = selectAnalyticsSessionId({ context, occurredAt, sourceSurface, now });
  const sessionId = selectedSession === undefined ? null : Number(selectedSession);
  return {
    client_id: context.clientId,
    timestamp_micros: occurredAt * 1000,
    events: [{ name: event.name, params: {
      ...event.params,
      ...(sessionId !== null && Number.isSafeInteger(sessionId) && sessionId > 0 ? { session_id: sessionId } : {}),
    } }],
  };
}
