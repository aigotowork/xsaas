/** @aiPurpose Cumulative quantity reversal of one immutable promotion reward source. */
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import type { PromotionGrantSource } from "./contracts";

/** @aiPurpose Request an absolute cumulative quantity. @aiUsage Trusted callers derive target and optional originalQuantity from the durable Reward; reuse requestKey and evidenceId unchanged on retry. */
export interface ReverseFromSourceInput {
  source: PromotionGrantSource;
  target: BillingTarget;
  cumulativeQuantity: number;
  originalQuantity?: number;
  evidenceId?: string;
  requestKey?: string;
}

export interface SourceReversalEffect {
  grantId: string;
  effectId: string;
  definition: DefinitionRef;
  unit: string;
  desired: number;
  reversed: number;
  unrecovered: number;
  held: number;
  consumed: number;
}

/** @aiPurpose Retain the receipt's cumulative outcome. @aiUsage Effects report their own units; replay returns the original receipt, while a new stale notification observes the current high-water quantity without another deduction. */
export interface ReverseFromSourceResult {
  originalQuantity: number;
  requestedQuantity: number;
  cumulativeQuantity: number;
  reversed: number;
  held: number;
  consumed: number;
  unrecovered: number;
  requiresReview: boolean;
  effects: SourceReversalEffect[];
  code?: "unsupported_effects" | "source_incomplete";
}
