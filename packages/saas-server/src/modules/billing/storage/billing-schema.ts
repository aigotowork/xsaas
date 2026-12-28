/** @aiPurpose Cohesive additive D1 billing facts with permanent identity and audit records. */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PaymentBinding, PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { BalanceCharge, BillingEventChange } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { paymentBindingField, paymentFactField } from "./billing-provider-fields";

function targetColumns() {
  return {
    scopeKey: text().notNull(),
    workspaceId: text().notNull(),
    resourceKind: text(),
    resourceId: text(),
  };
}

export const billingReceiptTable = sqliteTable("billing_receipt", {
  receiptId: text().primaryKey().notNull(),
  ...targetColumns(),
  requestKey: text().notNull(),
  command: text().notNull(),
  result: text().notNull(),
  guard: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [uniqueIndex("billing_receipt_scope_request").on(table.scopeKey, table.requestKey)]);

export const billingSourceTable = sqliteTable("billing_source", {
  sourceRecordId: text().primaryKey().notNull(),
  ...targetColumns(),
  sourceKey: text().notNull(),
  sourceKind: text().notNull(),
  sourceId: text().notNull(),
  parameters: text().notNull(),
  createdAt: integer().notNull(),
}, (table) => [uniqueIndex("billing_source_scope_key").on(table.scopeKey, table.sourceKey)]);

export const billingGrantTable = sqliteTable("billing_grant", {
  grantId: text().primaryKey().notNull(),
  ...targetColumns(),
  sourceRecordId: text().notNull().references(() => billingSourceTable.sourceRecordId),
  sourceKey: text().notNull(),
  sourceKind: text().notNull(),
  sourceId: text().notNull(),
  effectId: text().notNull(),
  packageId: text().notNull(),
  packageRevision: integer().notNull(),
  kind: text().notNull(),
  definitionId: text().notNull(),
  definitionRevision: integer().notNull(),
  unit: text().notNull(),
  amount: integer().notNull(),
  mode: text().notNull(),
  startsAt: integer().notNull(),
  expiresAt: integer(),
  periodStart: integer(),
  periodEnd: integer(),
  revokedAt: integer(),
  version: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_grant_source_effect").on(table.sourceRecordId, table.packageId, table.packageRevision, table.effectId),
  index("billing_grant_scope_created").on(table.scopeKey, table.createdAt, table.grantId),
  index("billing_grant_workspace_created").on(table.workspaceId, table.createdAt, table.grantId),
  index("billing_grant_balance_window").on(table.scopeKey, table.kind, table.definitionId, table.unit, table.periodStart, table.periodEnd, table.revokedAt),
]);

export const billingBalanceTable = sqliteTable("billing_balance", {
  balanceId: text().primaryKey().notNull(),
  ...targetColumns(),
  kind: text().notNull(),
  definitionId: text().notNull(),
  unit: text().notNull(),
  periodStart: integer(),
  periodEnd: integer(),
  version: integer().notNull(),
});

export const billingBucketTable = sqliteTable("billing_bucket", {
  bucketId: text().primaryKey().notNull(),
  ...targetColumns(),
  balanceId: text().notNull().references(() => billingBalanceTable.balanceId),
  grantId: text().notNull().references(() => billingGrantTable.grantId),
  kind: text().notNull(),
  definitionId: text().notNull(),
  definitionRevision: integer().notNull(),
  unit: text().notNull(),
  available: integer().notNull(),
  held: integer().notNull(),
  consumed: integer().notNull(),
  expired: integer().notNull(),
  reversed: integer().notNull(),
  startsAt: integer().notNull(),
  expiresAt: integer(),
  periodStart: integer(),
  periodEnd: integer(),
  revoked: integer().notNull(),
  version: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_bucket_grant").on(table.grantId),
  index("billing_bucket_balance_expiry").on(table.balanceId, table.expiresAt, table.bucketId),
  index("billing_bucket_scope_created").on(table.scopeKey, table.createdAt, table.bucketId),
]);

export const billingOperationTable = sqliteTable("billing_operation", {
  operationId: text().primaryKey().notNull(),
  ...targetColumns(),
  requestKey: text().notNull(),
  businessOperation: text().notNull(),
  actorKind: text().notNull(),
  actorId: text().notNull(),
  correlationId: text().notNull(),
  meterId: text().notNull(),
  meterRevision: integer().notNull(),
  upperBound: integer().notNull(),
  actualUsage: integer(),
  charges: text({ mode: "json" }).$type<BalanceCharge[]>().notNull(),
  settledCharges: text({ mode: "json" }).$type<BalanceCharge[]>().notNull(),
  state: text().notNull(),
  evidence: text(),
  version: integer().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_operation_scope_request").on(table.scopeKey, table.requestKey),
  index("billing_operation_scope_created").on(table.scopeKey, table.createdAt, table.operationId),
  index("billing_operation_created").on(table.createdAt, table.operationId),
  index("billing_operation_updated").on(table.updatedAt, table.operationId),
  index("billing_operation_state_updated").on(table.state, table.updatedAt, table.createdAt, table.operationId),
  index("billing_operation_workspace_created").on(table.workspaceId, table.createdAt, table.operationId),
  index("billing_operation_workspace_updated").on(table.workspaceId, table.updatedAt, table.operationId),
]);

export const billingAllocationTable = sqliteTable("billing_allocation", {
  allocationId: text().primaryKey().notNull(),
  operationId: text().notNull().references(() => billingOperationTable.operationId),
  bucketId: text().notNull().references(() => billingBucketTable.bucketId),
  amount: integer().notNull(),
  consumed: integer().notNull(),
}, (table) => [uniqueIndex("billing_allocation_operation_bucket").on(table.operationId, table.bucketId)]);

export const billingEventTable = sqliteTable("billing_event", {
  sequence: integer().primaryKey({ autoIncrement: true }),
  eventId: text().notNull(),
  schemaVersion: integer().notNull(),
  ...targetColumns(),
  requestKey: text().notNull(),
  type: text().notNull(),
  operationId: text(),
  grantId: text(),
  actorKind: text().notNull(),
  actorId: text().notNull(),
  reason: text().notNull(),
  correlationId: text().notNull(),
  sourceKey: text(),
  sourceId: text(),
  packageId: text(),
  packageRevision: integer(),
  meterId: text(),
  meterRevision: integer(),
  fulfillmentId: text(),
  change: text({ mode: "json" }).$type<BillingEventChange>().notNull(),
  occurredAt: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_event_identity").on(table.eventId),
  index("billing_event_scope_created").on(table.scopeKey, table.createdAt, table.eventId),
  index("billing_event_created").on(table.createdAt, table.eventId),
  index("billing_event_occurred").on(table.occurredAt, table.sequence, table.eventId),
  index("billing_event_actor_sequence").on(table.actorId, table.sequence),
  index("billing_event_type_sequence").on(table.type, table.sequence),
  index("billing_event_source_sequence").on(table.sourceId, table.sequence),
  index("billing_event_operation_sequence").on(table.operationId, table.sequence, table.eventId),
  index("billing_event_fulfillment_sequence").on(table.fulfillmentId, table.sequence),
]);

export const billingLedgerTable = sqliteTable("billing_ledger", {
  entryId: text().primaryKey().notNull(),
  ...targetColumns(),
  eventId: text().notNull().references(() => billingEventTable.eventId),
  bucketId: text().notNull().references(() => billingBucketTable.bucketId),
  operationId: text(),
  availableDelta: integer().notNull(),
  heldDelta: integer().notNull(),
  consumedDelta: integer().notNull(),
  expiredDelta: integer().notNull(),
  reversedDelta: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [
  index("billing_ledger_scope_created").on(table.scopeKey, table.createdAt, table.entryId),
  index("billing_ledger_operation_created").on(table.operationId, table.createdAt, table.entryId),
]);

export const billingPurchaseTable = sqliteTable("billing_purchase", {
  id: text().primaryKey().$defaultFn(() => `bp_${createRandomId()}`).notNull(),
  ...targetColumns(),
  actorId: text().notNull(),
  reason: text().notNull(),
  requestKey: text().notNull(),
  requestPayload: text().notNull(),
  productId: text().notNull(),
  productRevision: integer().notNull(),
  bindingSnapshot: text({ mode: "json" }).$type<PaymentBinding>().notNull(),
  discountSnapshot: text({ mode: "json" }).$type<CheckoutDiscountSnapshot>(),
  quantity: integer().notNull(),
  provider: text().notNull(),
  accountId: text().notNull(),
  providerMode: text().notNull(),
  status: text().notNull(),
  checkoutSessionId: text(),
  checkoutUrl: text(),
  customerId: text(),
  subscriptionId: text(),
  subscriptionItemId: text(),
  cancelAt: integer(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_purchase_scope_request").on(table.scopeKey, table.requestKey),
  uniqueIndex("billing_purchase_provider_session").on(table.provider, table.accountId, table.providerMode, table.checkoutSessionId),
  index("billing_purchase_provider_subscription").on(table.provider, table.accountId, table.providerMode, table.subscriptionId),
  index("billing_purchase_workspace_created").on(table.workspaceId, table.createdAt, table.id),
  index("billing_purchase_created").on(table.createdAt, table.id),
  index("billing_purchase_product_created").on(table.productId, table.productRevision, table.createdAt, table.id),
  index("billing_purchase_provider_customer").on(table.provider, table.accountId, table.providerMode, table.customerId),
  index("billing_purchase_provider_item").on(table.provider, table.accountId, table.providerMode, table.subscriptionItemId),
  index("billing_purchase_provider_price").on(table.provider, table.accountId, table.providerMode, paymentBindingField({ column: table.bindingSnapshot, kind: "price" })),
  index("billing_purchase_provider_product").on(table.provider, table.accountId, table.providerMode, paymentBindingField({ column: table.bindingSnapshot, kind: "product" })),
]);

export const billingPaymentFactTable = sqliteTable("billing_payment_fact", {
  id: text().primaryKey().$defaultFn(() => `bpf_${createRandomId()}`).notNull(),
  purchaseId: text().notNull().references(() => billingPurchaseTable.id),
  provider: text().notNull(),
  accountId: text().notNull(),
  providerMode: text().notNull(),
  eventId: text().notNull(),
  objectId: text().notNull(),
  coverageKey: text().notNull(),
  status: text().notNull(),
  coverageStart: integer().notNull(),
  coverageEnd: integer(),
  anchor: integer().notNull(),
  occurredAt: integer().notNull(),
  fact: text({ mode: "json" }).$type<PaymentFact>().notNull(),
  processedAt: integer(),
  nextAttemptAt: integer(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_payment_event_object").on(table.provider, table.accountId, table.providerMode, table.eventId, table.objectId),
  index("billing_payment_purchase_coverage").on(table.purchaseId, table.coverageKey, table.occurredAt),
  index("billing_payment_recovery").on(table.processedAt, table.nextAttemptAt),
  index("billing_payment_purchase_created").on(table.purchaseId, table.createdAt, table.id),
  index("billing_payment_status_created").on(table.status, table.createdAt, table.id),
  index("billing_payment_provider_invoice").on(table.provider, table.accountId, table.providerMode, paymentFactField({ column: table.fact, kind: "invoice" })),
  index("billing_payment_provider_intent").on(table.provider, table.accountId, table.providerMode, paymentFactField({ column: table.fact, kind: "payment_intent" })),
  index("billing_payment_provider_charge").on(table.provider, table.accountId, table.providerMode, paymentFactField({ column: table.fact, kind: "charge" })),
]);

export const billingFulfillmentTable = sqliteTable("billing_fulfillment", {
  id: text().primaryKey().$defaultFn(() => `bf_${createRandomId()}`).notNull(),
  ...targetColumns(),
  effectKey: text().notNull(),
  sourceId: text().notNull(),
  sourceKind: text().notNull(),
  effectSnapshot: text({ mode: "json" }).$type<GrantEffect>().notNull(),
  packageId: text().notNull(),
  packageRevision: integer().notNull(),
  effectId: text().notNull(),
  dueAt: integer().notNull(),
  expiresAt: integer(),
  status: text().notNull(),
  grantId: text(),
  code: text(),
  nextAttemptAt: integer(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
}, (table) => [
  uniqueIndex("billing_fulfillment_effect_key").on(table.effectKey),
  index("billing_fulfillment_scope_created").on(table.scopeKey, table.createdAt, table.id),
  index("billing_fulfillment_due").on(table.status, table.nextAttemptAt, table.dueAt),
  index("billing_fulfillment_status_due").on(table.status, table.dueAt, table.createdAt, table.id),
  index("billing_fulfillment_created").on(table.createdAt, table.id),
  index("billing_fulfillment_due_created").on(table.dueAt, table.id),
  index("billing_fulfillment_updated").on(table.updatedAt, table.id),
  index("billing_fulfillment_workspace_created").on(table.workspaceId, table.createdAt, table.id),
  index("billing_fulfillment_source_created").on(table.sourceKind, table.sourceId, table.createdAt, table.id),
]);

export const billingFulfillmentAttemptTable = sqliteTable("billing_fulfillment_attempt", {
  id: text().primaryKey().$defaultFn(() => `bfa_${createRandomId()}`).notNull(),
  fulfillmentId: text().notNull().references(() => billingFulfillmentTable.id),
  requestKey: text().notNull(),
  actorId: text().notNull(),
  reason: text().notNull(),
  startedAt: integer().notNull(),
  endedAt: integer(),
  outcome: text().notNull(),
  code: text(),
}, (table) => [
  uniqueIndex("billing_fulfillment_attempt_request").on(table.fulfillmentId, table.requestKey),
  index("billing_fulfillment_attempt_started").on(table.fulfillmentId, table.startedAt, table.id),
]);

export const billingCommerceRequestTable = sqliteTable("billing_commerce_request", {
  id: text().primaryKey().$defaultFn(() => `bcr_${createRandomId()}`).notNull(),
  ...targetColumns(),
  requestKey: text().notNull(),
  parameters: text().notNull(),
  createdAt: integer().notNull(),
}, (table) => [uniqueIndex("billing_commerce_request_scope_key").on(table.scopeKey, table.requestKey)]);
