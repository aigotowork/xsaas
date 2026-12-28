/** @aiPurpose Bound staff exception, audit and immutable review requests. */
import { BILLING_EXCEPTION_CATEGORIES } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import { BILLING_REVIEW_RESULT_MAX_LENGTH } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { billingQueryEntries, billingQueryTimestampSchema } from "./common";

export const billingReviewSubjectSchema = z.strictObject({
  kind: z.enum(["fulfillment", "payment", "operation"]),
  id: idField(),
});

export const billingExceptionQuerySchema = z.strictObject({
  ...billingQueryEntries,
  category: z.enum(BILLING_EXCEPTION_CATEGORIES),
  observedAt: billingQueryTimestampSchema.refine((value) => Number.isFinite(new Date(value).getTime()), validationKey("invalidDate")),
});

export const billingAuditQuerySchema = z.strictObject({
  ...billingQueryEntries,
  timeField: z.enum(["recorded", "occurred"]),
  actorId: idField().optional(),
  actorKind: z.enum(["user", "system", "provider"]).optional(),
  action: (maxString(128)).optional(),
  sourceId: idField().optional(),
  object: (z.strictObject({
      kind: z.enum(["operation", "fulfillment", "grant"]),
      id: idField(),
    })).optional(),
  outcome: (z.enum([
      "usage",
      "grant",
      "balance",
      "declined",
      "payment",
      "fulfillment",
    ])).optional(),
});

export const billingReviewCommandSchema = z.strictObject({
  subject: billingReviewSubjectSchema,
  requestKey: idField(),
  reason: trimmedString({ min: 1, max: BAN_REASON_MAX_LENGTH }),
  decision: z.enum(["follow_up", "escalated", "checked"]),
  result: trimmedString({ min: 1, max: BILLING_REVIEW_RESULT_MAX_LENGTH }),
  linkedAction: (z.strictObject({
      kind: z.enum(["fulfillment_attempt", "billing_event"]),
      id: idField(),
    })).optional(),
});

export const billingReviewQuerySchema = z.strictObject({
  ...billingQueryEntries,
  subject: billingReviewSubjectSchema.optional(),
  actorId: idField().optional(),
  decision: z.enum(["follow_up", "escalated", "checked"]).optional(),
});

export type BillingAuditQuery = z.output<typeof billingAuditQuerySchema>;
export type BillingReviewQuery = z.output<typeof billingReviewQuerySchema>;
