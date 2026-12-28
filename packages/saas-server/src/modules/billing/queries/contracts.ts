/** @aiPurpose Bounded staff query scope, page, time and stored-fact coverage contracts. */
import type { BillingTarget } from "../catalog/contracts";

export const BILLING_QUERY_DEFAULT_LIMIT = 25;
export const BILLING_QUERY_MAX_LIMIT = 100;
export const BILLING_QUERY_CURSOR_MAX_LENGTH = 4096;
export const BILLING_QUERY_DEFAULT_DAYS = 30;
export const BILLING_QUERY_MAX_DAYS = 90;

export type BillingQueryScope =
  | { kind: "platform" }
  | { kind: "workspace"; workspaceId: string; includeResources: boolean }
  | { kind: "target"; target: BillingTarget };

export interface BillingQueryTime {
  from: number;
  until: number;
}

export interface BillingQueryPageInput {
  limit?: number;
  cursor?: string;
}

/** Staff-only stored-fact reads. Absence of a time window selects the last 30 days. */
export interface BillingQueryInput {
  scope: BillingQueryScope;
  page?: BillingQueryPageInput;
  time?: BillingQueryTime;
}

interface BillingQueryCoverage {
  basis: "stored_facts";
  complete: boolean;
  limitations: string[];
}

export interface BillingQueryPage<T> {
  items: T[];
  nextCursor: string | null;
  evaluatedAt: number;
  scope: BillingQueryScope;
  coverage: BillingQueryCoverage;
}

export interface BillingQueryPosition {
  time: number;
  id: string;
}
