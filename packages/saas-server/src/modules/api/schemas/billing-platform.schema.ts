/** @aiPurpose Bounded billing read/checkout inputs and customer-safe machine response schemas. */
import { timestampString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { definitionRefSchema, billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { integerQueryField, isoDateSchema, nullableIsoDateSchema } from "./common.schema.ts";
import { checkoutDiscountSelectionSchema } from "../../billing/schemas/checkout-discount.schema.ts";
import { promotionOrderFactsResponseSchema } from "./promotion-orders.schema.ts";

const BILLING_HISTORY_PAGE_SIZE = 25;
const MAX_HISTORY_PAGE_SIZE = 100;
const MAX_CURSOR_LENGTH = 4096;
const operationStates = ["reserved", "started", "reconciliation_required", "committed", "released"] as const;
const resourceFields = {
  resourceKind: idField().optional(),
  resourceId: idField().optional(),
};
const dateFilter = z.string().max(32).check(timestampString());

const pageFields = {
  ...resourceFields,
  limit: integerQueryField({ min: 1, max: MAX_HISTORY_PAGE_SIZE, fallback: BILLING_HISTORY_PAGE_SIZE }),
  cursor: (z.string().min(1).max(MAX_CURSOR_LENGTH)).optional(),
};
const operationFilterFields = { operationId: idField().optional(), from: dateFilter.optional(), until: dateFilter.optional() };
export const billingTargetQuerySchema = z.object(resourceFields).refine(hasResourcePair, validationKey("invalidObject"));
export const billingPageQuerySchema = z.object(pageFields).refine((input) => hasResourcePair(input), validationKey("invalidObject"));
export const billingHistoryQuerySchema = z.object({
  ...pageFields, ...operationFilterFields, state: z.enum(operationStates).optional(),
}).refine((input) => hasResourcePair(input), validationKey("invalidObject")).refine((input) => hasDateRange(input), validationKey("invalidDate"));
export const billingEventQuerySchema = z.object({
  ...pageFields, ...operationFilterFields, type: idField().optional(),
}).refine((input) => hasResourcePair(input), validationKey("invalidObject")).refine((input) => hasDateRange(input), validationKey("invalidDate"));
export const billingOperationParamSchema = z.object({ teamId: idField(), operationId: idField() });
export const billingCheckoutBodySchema = z.strictObject({
  resource: billingTargetSchema.shape.resource.unwrap().optional(),
  productRef: definitionRefSchema,
  quantity: z.number().int().min(1).max(1_000_000),
  requestKey: idField(),
  discount: checkoutDiscountSelectionSchema.optional(),
});

const resourceSchema = (z.object({ kind: z.string(), id: z.string() })).optional();
const periodSchema = z.object({ start: isoDateSchema, end: isoDateSchema }).optional();
const chargeSchema = z.object({
  kind: z.enum(["credit", "period_quota"]), definition: definitionRefSchema,
  unit: z.string(), amount: z.number(), period: periodSchema,
});
const usageRecordSchema = z.object({
  operationId: z.string(), businessOperation: z.string(), resource: resourceSchema,
  meter: definitionRefSchema, upperBound: z.number(), actualUsage: z.number().nullable(),
  charges: z.array(chargeSchema), settledCharges: z.array(chargeSchema),
  state: z.enum(operationStates), createdAt: isoDateSchema, updatedAt: isoDateSchema,
});
export const billingOperationResponseSchema = usageRecordSchema.nullable();
export const billingUsagePageSchema = z.object({ items: z.array(usageRecordSchema), nextCursor: z.string().nullable() });
export const billingTimelinePageSchema = z.object({
  items: z.array(z.object({
    eventId: z.string(), type: z.string(), operationId: z.string().nullable(), sourceKind: z.literal("promotion").nullable(),
    grantId: z.string().nullable(), occurredAt: isoDateSchema, createdAt: isoDateSchema,
    change: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("usage"), state: z.enum(operationStates), upperBound: z.number(), actualUsage: z.number().nullable(), charges: z.array(chargeSchema) }),
      z.object({ kind: z.literal("grant"), action: z.enum(["issued", "revoked"]), definition: definitionRefSchema, unit: z.string(), amount: z.number() }),
      z.object({ kind: z.literal("balance"), action: z.enum(["granted", "adjusted", "reversed", "expired"]), definition: definitionRefSchema, unit: z.string(), amount: z.number() }),
    ]),
  })), nextCursor: z.string().nullable(),
});
export const billingSummarySchema = z.object({
  enabled: z.boolean(), target: billingTargetSchema,
  entitlements: z.array(z.object({
    ref: definitionRefSchema, definitions: z.array(definitionRefSchema), kind: z.enum(["feature", "capacity", "period_quota"]),
    amount: z.number(), grantIds: z.array(z.string()),
  })),
  grants: z.array(z.object({
    id: z.string(), packageRef: definitionRefSchema, entitlementRef: definitionRefSchema,
    sourceKind: z.enum(["promotion", "purchase", "subscription", "manual", "baseline", "legacy"]),
    kind: z.enum(["feature", "capacity", "period_quota", "credit_grant"]), amount: z.number(),
    startsAt: isoDateSchema, expiresAt: nullableIsoDateSchema,
    status: z.enum(["scheduled", "active", "expired", "revoked"]),
  })),
  balances: z.array(z.object({
    kind: z.enum(["credit", "period_quota"]), definition: definitionRefSchema, unit: z.string(),
    available: z.number(), held: z.number(), consumed: z.number(),
    nextExpiry: nullableIsoDateSchema, period: periodSchema,
  })),
});
export const billingPurchasePageSchema = z.object({
  items: z.array(z.object({
    id: z.string(), target: billingTargetSchema, productRef: definitionRefSchema, quantity: z.number(),
    status: z.enum(["pending", "paid", "canceled", "refunded", "disputed"]), createdAt: isoDateSchema,
    orderFacts: promotionOrderFactsResponseSchema.nullable(),
    fulfillmentStatus: z.enum(["pending", "blocked", "processing", "succeeded"]), reviewRequired: z.boolean(),
  })), nextCursor: z.string().nullable(),
});
export const billingFulfillmentPageSchema = z.object({
  items: z.array(z.object({
    id: z.string(), packageRef: definitionRefSchema,
    sourceKind: z.enum(["promotion", "purchase", "manual"]),
    status: z.enum(["scheduled", "pending", "processing", "retry_wait", "blocked", "succeeded", "canceled"]),
    startsAt: isoDateSchema, expiresAt: nullableIsoDateSchema,
  })), nextCursor: z.string().nullable(),
});
export const billingCheckoutResponseSchema = z.object({
  purchaseId: z.string(), payment: z.enum(["pending", "paid", "canceled", "refunded", "disputed"]),
  url: z.string().nullable(),
});

function hasResourcePair(input: { resourceKind?: string; resourceId?: string }): boolean {
  return Boolean(input.resourceKind) === Boolean(input.resourceId);
}

function hasDateRange(input: { from?: string; until?: string }): boolean {
  return !input.from || !input.until || Date.parse(input.from) < Date.parse(input.until);
}
