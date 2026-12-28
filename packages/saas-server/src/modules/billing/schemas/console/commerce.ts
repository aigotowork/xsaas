/** @aiPurpose Validate the finite purchase, payment, fulfillment and subscription query surface. */
import { EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { EMAIL_PATTERN, maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { billingQueryEntries, billingQueryScopeSchema } from "./common";

const paymentStatus = z.enum(["pending", "paid", "canceled", "refunded", "disputed"]);
const fulfillmentStatus = z.enum(["scheduled", "pending", "processing", "retry_wait", "blocked", "succeeded", "canceled"]);
const billingProviderLookupSchema = z.strictObject({
  provider: z.literal("stripe"), accountId: idField(), mode: z.enum(["test", "live"]),
  kind: z.enum(["session", "customer", "subscription", "item", "invoice", "payment_intent", "charge", "event", "price", "product"]),
  id: idField(),
});
export const purchaseQuerySchema = z.strictObject({
  ...billingQueryEntries,
  purchaseId: idField().optional(), productRef: definitionRefSchema.optional(), status: paymentStatus.optional(),
  actorEmail: (z.string().max(EMAIL_MAX_LENGTH).email({ pattern: EMAIL_PATTERN })).optional(),
  memberEmail: (z.string().max(EMAIL_MAX_LENGTH).email({ pattern: EMAIL_PATTERN })).optional(),
  provider: billingProviderLookupSchema.optional(),
});
export const purchaseLookupSchema = z.strictObject({ purchaseId: idField(), scope: billingQueryScopeSchema });
export const paymentFactQuerySchema = z.strictObject({
  ...billingQueryEntries, purchaseId: idField(), coverageKey: (maxString(4096)).optional(), status: paymentStatus.optional(),
});
export const fulfillmentQuerySchema = z.strictObject({
  ...billingQueryEntries, fulfillmentId: idField().optional(), sourceId: (maxString(4096)).optional(),
  sourceKind: z.enum(["purchase", "admin"]).optional(), packageRef: definitionRefSchema.optional(),
  effectId: (maxString(128)).optional(), status: fulfillmentStatus.optional(), code: (maxString(128)).optional(),
  timeField: z.enum(["createdAt", "dueAt", "updatedAt"]).optional(), paymentFactId: idField().optional(),
});
export const fulfillmentAttemptQuerySchema = z.strictObject({ ...billingQueryEntries, fulfillmentId: idField() });
export const fulfillmentLookupSchema = z.strictObject({ fulfillmentId: idField(), scope: billingQueryScopeSchema });
export const subscriptionQuerySchema = z.strictObject({
  ...billingQueryEntries, source: z.enum(["native", "legacy", "all"]).optional(),
  subscriptionId: idField().optional(), customerId: idField().optional(), status: (maxString(50)).optional(),
});
export const billingObjectLookupSchema = z.strictObject({
  ...billingQueryEntries,
  selector: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.enum(["purchase", "fulfillment", "operation", "grant", "bucket", "fact"]), id: idField() }),
    z.strictObject({ kind: z.literal("provider"), object: billingProviderLookupSchema }),
  ]),
});
