import type { FieldDescription, TableMetadata } from "./types";

const target = {
  scopeKey: { message: "scopeKey", format: "json" },
  workspaceId: { message: "workspaceId", references: "team.id" },
  resourceKind: "resourceKind", resourceId: "resourceId",
} as const satisfies Record<string, FieldDescription>;
const createdAt = { message: "createdAt", format: "unixMilliseconds" } as const;
const updatedAt = { message: "updatedAt", format: "unixMilliseconds" } as const;
const startsAt = { message: "startsAt", format: "unixMilliseconds" } as const;
const expiresAt = { message: "grantExpires", format: "unixMilliseconds" } as const;
const period = {
  periodStart: { message: "periodStart", format: "unixMilliseconds" },
  periodEnd: { message: "periodEnd", format: "unixMilliseconds" },
} as const;
const source = { sourceKey: "sourceKey", sourceKind: "sourceKind", sourceId: "sourceId" } as const;
const definition = { kind: "balanceKind", definitionId: "definitionId", unit: "billingUnit" } as const;
const actor = { actorKind: "actorKind", actorId: "billingActor", correlationId: "correlationId" } as const;
const provider = { provider: "provider", accountId: "providerAccount", providerMode: "providerMode" } as const;
const code = "fulfillmentCode";

export const billingDictionary = {
  billingReceiptTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/repository/ledger.ts",
    columns: {
      ...target, receiptId: "receiptId", requestKey: "requestKey", command: { message: "receiptCommand", format: "json" },
      result: { message: "receiptResult", format: "json" }, guard: "receiptGuard", createdAt,
    },
  },
  billingSourceTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/grants.ts",
    columns: {
      ...target, ...source, sourceRecordId: "sourceRecordId", parameters: { message: "sourceParameters", format: "json" }, createdAt,
    },
  },
  billingGrantTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/grants.ts; packages/saas-server/src/modules/billing/entitlements/selector.ts",
    columns: {
      ...target, ...source, ...definition, ...period, kind: "grantKind", grantId: "grantId", sourceRecordId: "sourceRecordId",
      effectId: "effectId", packageId: "packageId", packageRevision: "packageRevision",
      definitionRevision: "definitionRevision", amount: "grantAmount", mode: "grantMode", startsAt, expiresAt,
      revokedAt: { message: "grantRevokedAt", format: "unixMilliseconds" }, version: "optimisticVersion", createdAt,
    },
  },
  billingBalanceTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/balances.ts",
    columns: { ...target, ...definition, ...period, balanceId: "balanceId", version: "optimisticVersion" },
  },
  billingBucketTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/balances.ts; packages/saas-server/src/modules/billing/ledger/allocation.ts",
    columns: {
      ...target, ...definition, ...period, bucketId: "bucketId", balanceId: "balanceId", grantId: "grantId",
      definitionRevision: "definitionRevision", available: "available", held: "held", consumed: "consumed",
      expired: "expired", reversed: "reversed", startsAt, expiresAt,
      revoked: { message: "bucketRevoked", format: "boolean" }, version: "optimisticVersion", createdAt,
    },
  },
  billingOperationTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/usage.ts; packages/saas-server/src/modules/billing/ledger/contracts.ts",
    columns: {
      ...target, ...actor, operationId: "operationId", requestKey: "requestKey", businessOperation: "businessOperation",
      meterId: "meterId", meterRevision: "meterRevision", upperBound: "upperBound", actualUsage: "actualUsage",
      charges: "charges", settledCharges: "settledCharges", state: "operationState", evidence: "operationEvidence",
      version: "optimisticVersion", createdAt, updatedAt,
    },
  },
  billingAllocationTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/ledger/allocation.ts",
    columns: { allocationId: "allocationId", operationId: "operationId", bucketId: "bucketId", amount: "allocationAmount", consumed: "allocationConsumed" },
  },
  billingEventTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/repository/ledger-statements.ts; packages/saas-server/src/modules/billing/ledger/contracts.ts",
    columns: {
      ...target, ...actor, sequence: "eventSequence", eventId: "eventId", schemaVersion: "eventSchemaVersion",
      requestKey: "requestKey", type: "eventType", operationId: "eventOperation", grantId: "eventGrant", reason: "billingReason",
      sourceKey: "eventSourceKey", sourceId: "eventSourceId", packageId: "eventPackage", packageRevision: "eventPackageRevision",
      meterId: "eventMeter", meterRevision: "eventMeterRevision", fulfillmentId: { message: "eventFulfillment", references: "billing_fulfillment.id" },
      change: "eventChange", occurredAt: { message: "occurredAt", format: "unixMilliseconds" }, createdAt,
    },
  },
  billingLedgerTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/repository/ledger-intents.ts; packages/saas-server/src/modules/billing/ledger/balances.ts",
    columns: {
      ...target, entryId: "ledgerEntryId", eventId: "eventId", bucketId: "bucketId", operationId: "eventOperation",
      availableDelta: "availableDelta", heldDelta: "heldDelta", consumedDelta: "consumedDelta",
      expiredDelta: "expiredDelta", reversedDelta: "reversedDelta", createdAt,
    },
  },
  billingPurchaseTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/commerce/purchase.ts; packages/saas-server/src/modules/billing/commerce/payments.ts",
    columns: {
      ...target, ...provider, id: "id", actorId: "billingActor", reason: "billingReason", requestKey: "requestKey",
      requestPayload: { message: "purchaseRequest", format: "json" }, productId: "productId", productRevision: "productRevision",
      bindingSnapshot: "bindingSnapshot", discountSnapshot: "purchaseDiscountSnapshot", quantity: "purchaseQuantity", status: "purchaseStatus", checkoutSessionId: "checkoutSession",
      checkoutUrl: "checkoutUrl", customerId: "purchaseCustomer", subscriptionId: "purchaseSubscription",
      subscriptionItemId: "subscriptionItem", cancelAt: { message: "purchaseCancelAt", format: "unixMilliseconds" }, createdAt, updatedAt,
    },
  },
  billingPaymentFactTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/commerce/payments.ts; packages/saas-server/src/modules/billing/commerce/stripe.ts",
    columns: {
      ...provider, id: "id", purchaseId: "purchaseId", eventId: "providerEvent", objectId: "providerObject",
      coverageKey: "coverageKey", status: "paymentStatus", coverageStart: { message: "coverageStart", format: "unixMilliseconds" },
      coverageEnd: { message: "coverageEnd", format: "unixMilliseconds" }, anchor: { message: "paymentAnchor", format: "unixMilliseconds" },
      occurredAt: { message: "occurredAt", format: "unixMilliseconds" }, fact: "paymentFact",
      processedAt: { message: "paymentProcessed", format: "unixMilliseconds" },
      nextAttemptAt: { message: "paymentNextAttempt", format: "unixMilliseconds" }, createdAt,
    },
  },
  billingFulfillmentTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/fulfillment/service.ts; packages/saas-server/src/modules/billing/fulfillment/contracts.ts",
    columns: {
      ...target, id: "id", effectKey: "effectKey", sourceId: "fulfillmentSource", sourceKind: "fulfillmentSourceKind",
      effectSnapshot: "effectSnapshot", packageId: "packageId", packageRevision: "packageRevision", effectId: "effectId",
      dueAt: { message: "fulfillmentDue", format: "unixMilliseconds" }, expiresAt,
      status: "fulfillmentStatus", grantId: { message: "fulfilledGrant", references: "billing_grant.grantId" }, code,
      nextAttemptAt: { message: "fulfillmentNextAttempt", format: "unixMilliseconds" }, createdAt, updatedAt,
    },
  },
  billingFulfillmentAttemptTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/fulfillment/service.ts",
    columns: {
      id: "id", fulfillmentId: "fulfillmentId", requestKey: "requestKey", actorId: "billingActor", reason: "billingReason",
      startedAt: { message: "attemptStarted", format: "unixMilliseconds" }, endedAt: { message: "attemptEnded", format: "unixMilliseconds" },
      outcome: "attemptOutcome", code,
    },
  },
  billingCommerceRequestTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-schema.ts; packages/saas-server/src/modules/billing/fulfillment/service.ts",
    columns: { ...target, id: "id", requestKey: "requestKey", parameters: { message: "commerceParameters", format: "json" }, createdAt },
  },
  billingReviewTable: {
    source: "packages/saas-server/src/modules/billing/storage/billing-review-schema.ts; packages/saas-server/src/modules/billing/queries/reviews/service.ts",
    columns: {
      ...target, id: "id", subjectKind: "reviewSubjectKind", subjectId: "reviewSubjectId", actorId: "billingActor",
      requestKey: "reviewRequestKey", parameters: { message: "reviewParameters", format: "json" },
      reason: "billingReason", decision: "reviewDecision", result: "reviewResult", linkedActionKind: "reviewActionKind",
      linkedActionId: "reviewActionId", createdAt,
    },
  },
} satisfies Record<string, TableMetadata>;
