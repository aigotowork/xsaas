/** @aiPurpose Validate bounded staff query scope, page and UTC time windows. */
import { billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { BILLING_QUERY_CURSOR_MAX_LENGTH, BILLING_QUERY_MAX_DAYS, BILLING_QUERY_MAX_LIMIT } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { maxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const billingQueryTimestampSchema = z.number().int().min(0);
export const billingQueryScopeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("platform") }),
  z.strictObject({ kind: z.literal("workspace"), workspaceId: idField(), includeResources: z.boolean() }),
  z.strictObject({ kind: z.literal("target"), target: billingTargetSchema }),
]);
export const billingQueryPageSchema = z.strictObject({
  limit: (z.number().int().min(1).max(BILLING_QUERY_MAX_LIMIT)).optional(),
  cursor: (maxString(BILLING_QUERY_CURSOR_MAX_LENGTH)).optional(),
});
export const billingQueryTimeSchema = z.strictObject({ from: billingQueryTimestampSchema, until: billingQueryTimestampSchema }).refine((input) => input.from < input.until && input.until - input.from <= BILLING_QUERY_MAX_DAYS * 86_400_000, validationKey("invalidDate"));
export const billingQueryEntries = {
  scope: billingQueryScopeSchema,
  page: billingQueryPageSchema.optional(),
  time: billingQueryTimeSchema.optional(),
};
