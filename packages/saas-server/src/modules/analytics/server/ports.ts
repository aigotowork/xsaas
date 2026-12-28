import type { AnalyticsConfigurationSummary } from "@xsaas/app/config/contracts.ts";
import type { AnalyticsRepo } from "@xsaas/saas-server/modules/analytics/repository/index.ts";
import type { createMeasurementPayload } from "../policy/index";

export interface AnalyticsQueue {
  enqueue(input: { recordId: string; runAt: number }): Promise<void>;
  enqueueBatch(input: { recordIds: readonly string[]; runAt: number }): Promise<void>;
}

export interface AnalyticsTransport {
  /** Credentials stay inside the provider adapter; exceptions must never expose the URL. */
  send(input: { measurementId: string; apiSecret: string; payload: ReturnType<typeof createMeasurementPayload> }): Promise<number>;
}

export interface AnalyticsDependencies {
  repo: AnalyticsRepo;
  queue: AnalyticsQueue;
  transport: AnalyticsTransport;
  config(): AnalyticsConfigurationSummary & { measurementId?: string; apiSecret?: string };
  now(): number;
  randomId(): string;
  hashToken(token: string): Promise<string>;
}
