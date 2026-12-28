/** @aiPurpose Supply fixed, synthetic native billing evidence for staff investigation stories without provider access. */
import type { CatalogDocument, PackageDefinition, WalletDefinition, MeterDefinition, ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { PurchaseQueryRecord, PaymentFactQueryRecord, FulfillmentQueryRecord, SubscriptionQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { UsageOperation, GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { CheckoutRecoveryInspection, CheckoutRecoveryLocal } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";

export const observedAt = Date.UTC(2026, 9, 15, 12);
export const target = { workspaceId: "workspace-preview", resource: { kind: "project", id: "project-preview" } };
export const wallet: WalletDefinition = { id: "preview-credits", revision: 2, name: "Processing credits", kind: "credit_wallet", scope: { kind: "resource", resourceType: "project" }, unit: { id: "credit", maximum: 1000000 }, consumption: "earliest_expiry_first" };
export const packageDefinition: PackageDefinition = { id: "preview-package", revision: 3, name: "Processing allowance", kind: "package", effects: [{ id: "credits", kind: "credit_grant", wallet, amount: 100, schedule: { kind: "payment_once" }, eligibility: "explicit_grant", expiry: { kind: "after_days", days: 30 } }] };
export const meter: MeterDefinition = { id: "preview-processing", revision: 2, name: "Processing", kind: "meter", scope: wallet.scope, usageUnit: { id: "job", maximum: 1000 }, debits: [{ kind: "credit", wallet, strategy: { kind: "per_unit", amount: 2 } }], requiredFeatures: [] };
export const paidPackage: PackageDefinition = { ...packageDefinition, id: "preview-paid-package", name: "Paid processing allowance", effects: [{ id: "credits", kind: "credit_grant", wallet, amount: 100, schedule: { kind: "payment_once" }, eligibility: "paid_coverage", expiry: { kind: "after_days", days: 30 } }] };
export const product: ProductDefinition = { id: "preview-product", revision: 4, name: "Processing pack", kind: "one_time", price: { amountMinor: 2500, currency: "usd" }, packages: [paidPackage], meters: [meter], maximumQuantity: 10 };
export const catalog: CatalogDocument = { schemaVersion: 1, entitlements: [], wallets: [wallet], packages: [packageDefinition, paidPackage], meters: [meter], products: [product], sales: [{ id: "preview-sale", product }] };
export const binding: PaymentBinding = { provider: "stripe", accountId: "acct_preview", mode: "test", productRef: product, productId: "prod_preview", priceId: "price_preview", verifiedPrice: product.price };
export const purchase: PurchaseQueryRecord = {
  purchase: { id: "purchase-preview", target, productRef: product, binding, quantity: 1, actorId: "checkout-actor-preview", requestKey: "checkout-original-key", createdAt: observedAt - 3600000, status: "paid", checkoutSessionId: null, checkoutUrl: null, customerId: "cus_preview", subscriptionId: null, subscriptionItemId: null, cancelAt: null },
  actorEmail: null, workspaceName: "Research workspace", fulfillments: { scheduled: 0, pending: 0, processing: 0, retry_wait: 1, blocked: 0, succeeded: 0, canceled: 0 }, reviewRequired: true, paymentProcessingPending: false,
};
export const payment: PaymentFactQueryRecord = {
  id: "payment-preview", purchaseId: purchase.purchase.id, createdAt: observedAt - 3500000, processedAt: observedAt - 3400000, nextAttemptAt: null,
  fact: { ...binding, eventId: "evt_preview", objectId: "pi_preview", customerId: "cus_preview", productId: binding.productId, priceId: binding.priceId, coverageKey: "coverage-preview", quantity: 1, status: "paid", coverageStart: observedAt - 3600000, coverageEnd: null, anchor: observedAt - 3600000, occurredAt: observedAt - 3550000 },
};
export const fulfillment: FulfillmentQueryRecord = {
  id: "fulfillment-preview", workspaceId: target.workspaceId, sourceId: purchase.purchase.id, status: "retry_wait", code: "provider_unavailable", grantId: null, attempts: [], target,
  effect: { key: "effect-preview", target, packageRef: paidPackage, effect: paidPackage.effects[0], quantity: 1, startsAt: observedAt - 3400000, anchor: observedAt - 3400000, expiresAt: observedAt + 2592000000, periodEnd: null, sourceId: purchase.purchase.id, sourceKind: "purchase", actorId: "checkout-actor-preview", reason: "Verified payment" },
  dueAt: observedAt - 3400000, nextAttemptAt: observedAt + 60000, createdAt: observedAt - 3400000, updatedAt: observedAt - 60000, attemptCount: 1, lastAttempt: null, phase: "waiting_retry",
};
export const subscription: SubscriptionQueryRecord = { id: "legacy-preview", source: "legacy_team_subscription", target, subscriptionId: "sub_preview", subscriptionItemId: null, customerId: "cus_preview", status: "active", productRef: null, purchaseId: null, interval: "month", accessExpiresAt: observedAt + 86400000, cancelAt: null, cancelAtPeriodEnd: false, providerScope: binding, createdAt: observedAt - 86400000 };
export const operation: UsageOperation = { operationId: "operation-preview", target, requestKey: "usage-original-key", businessOperation: "processing", initiatingActor: { kind: "user", id: "operator-preview" }, correlationId: "job-preview", meter, upperBound: 10, actualUsage: null, charges: [{ kind: "credit", definition: wallet, unit: wallet.unit.id, amount: 20 }], settledCharges: [], state: "reconciliation_required", evidence: null, createdAt: observedAt - 300000, updatedAt: observedAt };
export const grant: GrantRecord = { grantId: "grant-preview", target, effectId: "credits", packageRef: packageDefinition, kind: "credit", definition: wallet, unit: wallet.unit.id, amount: 100, mode: "add", startsAt: observedAt - 86400000, expiresAt: observedAt + 86400000, sourceKey: "purchase-preview/credits", sourceKind: "purchase", sourceId: purchase.purchase.id, revokedAt: null };
export const localRecovery: CheckoutRecoveryLocal = { purchase: purchase.purchase, admissionId: "admission-preview", admissionSessionId: null, link: "unlinked", createRetryBefore: observedAt - 60000, paymentFacts: { phase: "recorded", count: 1, unprocessed: 0 } };
export const inspection: CheckoutRecoveryInspection = { local: localRecovery, observedAt, scope: binding, discovery: "owned_customer", coverage: "incomplete", candidates: [], resolution: "incomplete", sessionId: null, reasons: ["population_incomplete"] };

/** @aiPurpose Preserve native query scope, stored-fact limits and deterministic observation times. @aiUsage Pass a finite set of synthetic facts into the production presentation components. */
export function queryPage<T>(items: T[]): BillingQueryPage<T> {
  return { items, nextCursor: null, evaluatedAt: observedAt, scope: { kind: "target", target }, coverage: { basis: "stored_facts", complete: false, limitations: ["provider_history_not_mirrored"] } };
}

export const manualEffect: GrantEffect = { ...fulfillment.effect, key: "manual-effect-preview", packageRef: packageDefinition, effect: packageDefinition.effects[0], sourceId: "manual-source-preview", sourceKind: "admin", actorId: "staff-preview", reason: "Restore the verified allowance" };
