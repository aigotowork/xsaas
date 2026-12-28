/** @aiPurpose Declare distinct stored-fact investigation populations and original object references. */
import type { BillingTarget, DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingQueryInput } from "../contracts";

export const BILLING_EXCEPTION_CATEGORIES = [
  "fulfillment_blocked",
  "fulfillment_retry_wait",
  "fulfillment_overdue",
  "payment_delayed",
  "payment_review",
  "usage_reconciliation",
  "usage_stale",
] as const;

export type BillingExceptionCategory =
  (typeof BILLING_EXCEPTION_CATEGORIES)[number];
export type BillingReviewSubjectKind = "fulfillment" | "payment" | "operation";

export interface BillingExceptionQuery extends BillingQueryInput {
  category: BillingExceptionCategory;
  observedAt: number;
}

export interface BillingException {
  category: BillingExceptionCategory;
  subject: { kind: BillingReviewSubjectKind; id: string };
  target: BillingTarget;
  sourceId: string | null;
  status: string;
  code: string | null;
  createdAt: number;
  updatedAt: number;
  dueAt: number | null;
  nextAttemptAt: number | null;
  occurredAt: number | null;
  definition: DefinitionRef | null;
  nextStep: "fulfillment_detail" | "payment_detail" | "trusted_executor";
}
