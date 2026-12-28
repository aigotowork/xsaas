import type { AnalyticsBrowserContext } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import type { AnalyticsContextRecord, AnalyticsDeliveryState, AnalyticsOutboxRecord } from "@xsaas/saas-server/modules/analytics/model/index.ts";

export interface AnalyticsContextRepo {
  /** Insert once and revoke the prior capability in one atomic D1 batch. Never refresh a token. */
  syncAtomically(input: Pick<AnalyticsBrowserContext, "clientId" | "sessionId" | "consentRevision"> & {
    userId: string | null;
    token: string;
    previousHash?: string;
    now: number;
  }): Promise<string | null>;
  getId(input: { token: string; userId: string | null; now: number }): Promise<string | null>;
  find(contextId: string): Promise<AnalyticsContextRecord | null>;
  bindUserIfAnonymous(input: { contextId: string; userId: string; now: number }): Promise<boolean>;
  read(input: { contextId: string; now: number }): Promise<AnalyticsBrowserContext | null>;
  revoke(input: { token: string; now: number }): Promise<void>;
  bindSource(input: { sourceKey: string; contextId: string; now: number }): Promise<void>;
  readSource(input: { sourceKey: string; now: number }): Promise<string | null>;
}

export interface AnalyticsClaimResult {
  recordId: string;
  claimToken: string;
  state: AnalyticsDeliveryState;
  reason: string | null;
  nextAttemptAt?: number | null;
  now: number;
}

export interface AnalyticsOutboxRepo {
  /** Unique eventName/sourceKey wins permanently, including skipped records. */
  persist(record: Omit<AnalyticsOutboxRecord, "id">): Promise<{ status: string; recordId: string | null }>;
  /** Atomic due-time/attempt/lease compare-and-set; an expired lease preserves uncertainty. */
  claim(input: { recordId: string; claimToken: string; now: number }): Promise<AnalyticsOutboxRecord | null>;
  finish(input: AnalyticsClaimResult): Promise<void>;
  /** Bounded claim recovery and retention; never mutates source business facts. */
  sweep(input: { now: number; limit: number; enabled: boolean }): Promise<readonly string[]>;
  markDispatched(input: { recordIds: readonly string[]; now: number }): Promise<void>;
  countStates(now: number): Promise<readonly { state: AnalyticsDeliveryState | null; total: number }[]>;
}

export interface AnalyticsRepo {
  contexts: AnalyticsContextRepo;
  outbox: AnalyticsOutboxRepo;
}
