/** @aiPurpose Map Billing purchase persistence rows into the canonical domain purchase value. */
import "server-only";
import { billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { PurchaseSnapshot } from "@xsaas/saas-server/modules/billing/model/index.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

/** @aiPurpose Project the stored purchase and its fixed historical checkout terms. */
export function toBillingPurchase(row: typeof purchases.$inferSelect): Purchase {
  return {
    id: row.id, target: { workspaceId: row.workspaceId, ...(row.resourceKind && row.resourceId ? { resource: { kind: row.resourceKind, id: row.resourceId } } : {}) },
    productRef: { id: row.productId, revision: row.productRevision }, binding: row.bindingSnapshot,
    discountSnapshot: row.discountSnapshot,
    quantity: row.quantity, actorId: row.actorId, requestKey: row.requestKey, createdAt: row.createdAt,
    status: row.status as Purchase["status"], checkoutSessionId: row.checkoutSessionId, checkoutUrl: row.checkoutUrl,
    customerId: row.customerId, subscriptionId: row.subscriptionId, subscriptionItemId: row.subscriptionItemId, cancelAt: row.cancelAt,
  };
}

export function toPurchaseSnapshot(row: typeof purchases.$inferSelect): PurchaseSnapshot {
  return { ...toBillingPurchase(row), reason: row.reason, requestPayload: row.requestPayload, updatedAt: row.updatedAt,
    providerScope: { provider: row.provider as PurchaseSnapshot["providerScope"]["provider"], accountId: row.accountId, mode: row.providerMode as PurchaseSnapshot["providerScope"]["mode"] } };
}
export function purchaseColumns(purchase: PurchaseSnapshot): typeof purchases.$inferSelect {
  return { id: purchase.id, ...targetFields(purchase.target), actorId: purchase.actorId, reason: purchase.reason,
    requestKey: purchase.requestKey, requestPayload: purchase.requestPayload, productId: purchase.productRef.id,
    productRevision: purchase.productRef.revision, bindingSnapshot: purchase.binding, discountSnapshot: purchase.discountSnapshot ?? null,
    quantity: purchase.quantity, provider: purchase.providerScope.provider, accountId: purchase.providerScope.accountId,
    providerMode: purchase.providerScope.mode, status: purchase.status, checkoutSessionId: purchase.checkoutSessionId,
    checkoutUrl: purchase.checkoutUrl, customerId: purchase.customerId, subscriptionId: purchase.subscriptionId,
    subscriptionItemId: purchase.subscriptionItemId, cancelAt: purchase.cancelAt, createdAt: purchase.createdAt, updatedAt: purchase.updatedAt };
}
