import type { BillingReviewReceipt } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Persist append-only staff review decisions without changing payment, fulfillment or settlement facts. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { type CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { billingReviewCommandSchema, billingReviewQuerySchema, billingReviewSubjectSchema, type BillingReviewQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import type { BillingReviewCommand, BillingReviewObject, BillingReviewRecord, BillingReviewSubject } from "./contracts";

/** @aiPurpose Record one decision with a permanent idempotency identity. @aiUsage Live staff wrapper supplies actorId, never browser identity. */
export async function recordBillingReview({
  input: raw,
  actorId,
  runtime,
}: {
  input: BillingReviewCommand;
  actorId: string;
  runtime: CommerceRuntime;
}): Promise<BillingReviewRecord> {
  const input = billingReviewCommandSchema.parse(raw);
  if (!actorId || actorId.length > ID_MAX_LENGTH) {
    throw reviewError("billing_invalid_actor");
  }
  const { now } = runtime;
  const parameters = canonical(input);
  const existing = await runtime.repo.reviews.readCommand({ actorId, requestKey: input.requestKey });
  if (existing) {
    return replayReview({ row: existing, parameters });
  }
  const object = await getBillingReviewObject({
    subject: input.subject,
    runtime,
  });
  if (!object) {
    throw reviewError("billing_review_subject_not_found");
  }
  if (input.linkedAction) {
    if (input.linkedAction.kind === "fulfillment_attempt" && input.subject.kind !== "fulfillment") {
      throw reviewError("billing_review_action_mismatch");
    }
    const linked = await runtime.repo.reviews.hasLinkedAction({ command: input, object });
    if (!linked) {
      throw reviewError("billing_review_action_mismatch");
    }
  }
  await runtime.repo.reviews.append({ command: input, actorId, target: object.target, parameters, now });
  const recorded = await runtime.repo.reviews.readCommand({ actorId, requestKey: input.requestKey });
  if (!recorded) {
    throw reviewError("billing_review_write_unconfirmed");
  }
  return replayReview({ row: recorded, parameters });
}

/** @aiPurpose Page recorded decisions independently of domain process events. @aiUsage Subject detail or review audit. */
export async function queryBillingReviews({
  input: raw,
  runtime,
}: {
  input: BillingReviewQuery;
  runtime: CommerceRuntime;
}) {
  const input = billingReviewQuerySchema.parse(raw);
  const { now } = runtime;
  return runtime.repo.reviews.list({ input, now });
}

/** @aiPurpose Load the exact durable subject and its original scope. @aiUsage Review context; this read never starts recovery. */
export async function getBillingReviewObject({
  subject: raw,
  runtime,
}: {
  subject: BillingReviewSubject;
  runtime: CommerceRuntime;
}): Promise<BillingReviewObject | null> {
  const subject = billingReviewSubjectSchema.parse(raw);
  return runtime.repo.reviews.getObject({ subject });
}

function replayReview({
  row,
  parameters,
}: {
  row: BillingReviewReceipt;
  parameters: string;
}): BillingReviewRecord {
  if (row.parameters !== parameters) {
    throw reviewError("billing_request_conflict");
  }
  return row.record;
}

function reviewError(code: string) {
  return new ActionError(code, {
    key: "Client.Admin.Billing.WorkbenchConsole.reviewFailure",
  });
}
