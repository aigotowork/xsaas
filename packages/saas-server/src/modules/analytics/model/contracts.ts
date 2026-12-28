import type { AnalyticsBrowserContext, AnalyticsEvent, AnalyticsSourceSurface } from "../contracts";

export const ANALYTICS_DELIVERY_STATES = ["pending", "retry", "accepted", "unknown", "skipped", "expired"] as const;

export type AnalyticsDeliveryState = typeof ANALYTICS_DELIVERY_STATES[number];

export interface AnalyticsContextRecord extends Omit<AnalyticsBrowserContext, "clientId" | "sessionId"> {
  clientId: string | null;
  sessionId: string | null;
  id: string;
  userId: string | null;
  revokedAt: number | null;
}

export interface AnalyticsOutboxRecord {
  id: string;
  sourceKey: string;
  eventName: string;
  event: AnalyticsEvent | null;
  sourceSurface: AnalyticsSourceSurface;
  contextId: string | null;
  consentRevision: string | null;
  occurredAt: number;
  createdAt: number;
  updatedAt: number;
  mappingVersion: number;
  state: AnalyticsDeliveryState;
  reason: string | null;
  attempts: number;
  nextAttemptAt: number | null;
  dispatchAfter: number | null;
  claimToken: string | null;
  claimUntil: number | null;
  diagnosticUntil: number;
  purgeAt: number;
}
