/** @aiPurpose Define durable staff decisions and the unchanged original facts they review. */
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingReviewSubjectKind } from "../exceptions/contracts";

export const BILLING_REVIEW_RESULT_MAX_LENGTH = 2000;

export interface BillingReviewSubject {
  kind: BillingReviewSubjectKind;
  id: string;
}

export interface BillingReviewCommand {
  subject: BillingReviewSubject;
  requestKey: string;
  reason: string;
  decision: "follow_up" | "escalated" | "checked";
  result: string;
  linkedAction?: { kind: "fulfillment_attempt" | "billing_event"; id: string };
}

export interface BillingReviewRecord extends BillingReviewCommand {
  id: string;
  target: BillingTarget;
  actorId: string;
  createdAt: number;
}

export interface BillingReviewObject {
  subject: BillingReviewSubject;
  target: BillingTarget;
  status: string;
  sourceId: string | null;
  createdAt: number;
  updatedAt: number;
  occurredAt: number | null;
  dueAt: number | null;
  nextAttemptAt: number | null;
  processedAt: number | null;
  code: string | null;
  requiresReview: boolean | null;
  evidence: string | null;
  providerObjectId: string | null;
}
