/** @aiPurpose Bound staff billing forms while reusing the catalog's canonical references and targets. */
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { billingTargetSchema, definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const BILLING_DRAFT_MAX_LENGTH = 262_144;
const timestamp = z.number().int().min(0);
const reason = trimmedString({ min: 1, max: BAN_REASON_MAX_LENGTH });
const requestKey = idField();
const mutation = { target: billingTargetSchema, reason, requestKey };

export const billingGrantSchema = z.object({
    ...mutation,
    packageRef: definitionRefSchema,
    startsAt: timestamp,
    expiresAt: timestamp.nullable(),
  }).refine((input) => input.expiresAt === null || input.expiresAt > input.startsAt, validationKey("invalidDate"));

export const billingAdjustmentSchema = z.object({
  ...mutation,
  wallet: definitionRefSchema,
  amount: z.number().int().refine((amount) => amount !== 0, validationKey("invalidNumber")),
  expiresAt: timestamp.nullable(),
});

export const billingRevokeSchema = z.object({
  ...mutation,
  grantId: idField(),
});
export const billingRetrySchema = z.object({
  workspaceId: idField(),
  fulfillmentId: idField(),
  reason,
  requestKey,
});
export const billingDraftSchema = z.object({
  json: maxString(BILLING_DRAFT_MAX_LENGTH),
});
export const billingDraftStartSchema = z.object({
  kind: z.enum([
    "feature",
    "capacity",
    "period_quota",
    "credit_wallet",
    "package",
    "subscription",
    "one_time",
    "meter",
  ]),
  id: idField(),
  name: trimmedString({ min: 1, max: 200 }),
});
export const billingDraftCloneSchema = z.object({
  collection: z.enum([
    "entitlements",
    "wallets",
    "packages",
    "products",
    "meters",
  ]),
  ref: definitionRefSchema,
});

export const billingHistorySchema = z.object({
    view: (z.enum([
        "grants",
        "balances",
        "buckets",
        "operations",
        "fulfillments",
        "ledger",
        "events",
      ])).prefault("grants"),
    cursor: (maxString(1024)).optional(),
    state: (z.enum([
        "reserved",
        "started",
        "reconciliation_required",
        "committed",
        "released",
      ])).optional(),
    status: (z.enum([
        "scheduled",
        "pending",
        "processing",
        "retry_wait",
        "blocked",
        "succeeded",
        "canceled",
      ])).optional(),
    type: (maxString(128)).optional(),
    operationId: (maxString(128)).optional(),
    from: timestamp.optional(),
    until: timestamp.optional(),
    resourceKind: (maxString(128)).optional(),
    resourceId: (maxString(128)).optional(),
  }).refine((input) => Boolean(input.resourceKind) === Boolean(input.resourceId), validationKey("required"));

export type BillingGrantInput = z.output<typeof billingGrantSchema>;
export type BillingAdjustmentInput = z.output<typeof billingAdjustmentSchema>;
export type BillingRevokeInput = z.output<typeof billingRevokeSchema>;
export type BillingRetryInput = z.output<typeof billingRetrySchema>;
export type BillingAdminHistoryInput = z.output<typeof billingHistorySchema>;
