/** @aiPurpose Bound customer lookup, operation filtering and evidence pagination for staff console reads. */
import { EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { billingQueryEntries, billingQueryPageSchema, billingQueryScopeSchema } from "./common";

export const operationQuerySchema = z.strictObject({
  ...billingQueryEntries,
  operationId: idField().optional(),
  correlationId: idField().optional(),
  businessOperation: (maxString(128)).optional(),
  meterRef: definitionRefSchema.optional(),
  state: z.enum(["reserved", "started", "reconciliation_required", "committed", "released"]).optional(),
  timeField: z.enum(["createdAt", "updatedAt"]).prefault("createdAt"),
});

export const operationLookupSchema = z.strictObject({
  scope: billingQueryScopeSchema,
  operationId: idField(),
});

export const allocationQuerySchema = z.strictObject({
  scope: billingQueryScopeSchema,
  page: billingQueryPageSchema.optional(),
  operationId: idField(),
});

export const assetWorkspaceQuerySchema = z.strictObject({
  search: (maxString(EMAIL_MAX_LENGTH)).optional(),
  kind: z.enum(["all", "personal", "shared"]).prefault("all"),
  page: billingQueryPageSchema.optional(),
});
