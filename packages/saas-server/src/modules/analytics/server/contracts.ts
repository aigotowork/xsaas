import type { AnalyticsConfigurationSummary } from "@xsaas/app/config/contracts.ts";
import type { AnalyticsBrowserContext, AnalyticsEvent, AnalyticsPolicy, AnalyticsSourceSurface } from "../contracts";
import type { AnalyticsDeliveryState } from "../model/index";

export const ANALYTICS_CONTEXT_COOKIE = "analytics_context";

export interface AnalyticsProducerInput {
  sourceKey: string;
  occurredAt: number;
  event: AnalyticsEvent;
  policy: AnalyticsPolicy;
  sourceSurface: AnalyticsSourceSurface;
  contextId: string | null;
}

export interface AnalyticsContextSync {
  contextToken: string;
  clientId: string;
  sessionId?: string;
  consentRevision: string;
  userId: string | null;
  previousToken?: string;
}

/** Trusted web authentication supplies the proven account; tokens never establish identity. */
export interface AnalyticsContexts {
  sync(input: AnalyticsContextSync): Promise<string | null>;
  getId(input: { contextToken: string; userId: string | null }): Promise<string | null>;
  bindUser(input: { contextId: string | null; userId: string }): Promise<boolean>;
  read(input: { contextId: string | null; now?: number }): Promise<AnalyticsBrowserContext | null>;
  revoke(contextToken: string): Promise<void>;
  bindSource(input: { sourceKey: string; contextId: string | null }): Promise<void>;
  readSource(sourceKey: string): Promise<string | null>;
}

/** Post-commit projection never rejects the committed business result. */
export interface AnalyticsEvents {
  record(input: AnalyticsProducerInput): Promise<{ status: string }>;
}

export interface AnalyticsDelivery {
  deliver(input: { recordId: string; now?: number }): Promise<void>;
  recover(input?: { now?: Date; limit?: number }): Promise<number>;
}

export interface AnalyticsDeliveryStatus {
  configuration: AnalyticsConfigurationSummary;
  delivery: { available: true; counts: Record<AnalyticsDeliveryState, number> } | { available: false };
}

/** Supply only after the application has checked its existing administrator permission. */
export interface AnalyticsStatus {
  get(): Promise<AnalyticsDeliveryStatus>;
}

export interface AnalyticsService {
  contexts: AnalyticsContexts;
  events: AnalyticsEvents;
  delivery: AnalyticsDelivery;
  status: AnalyticsStatus;
}
