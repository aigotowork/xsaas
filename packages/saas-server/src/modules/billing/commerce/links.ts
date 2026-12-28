/** @aiPurpose Atomically preserve the original purchase and optional native admission association. */
import "server-only";
import type { CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { canonical, targetFields } from "../ledger/values";
import { type CommerceRuntime } from "./runtime";
import { toPurchase } from "./purchase";

import type { CheckoutLink, PurchaseSnapshot as CheckoutPurchaseRow } from "../model/index";
export type { CheckoutLink } from "../model/index";

export async function readCheckoutAdmission({ runtime, purchase }: { runtime: CommerceRuntime; purchase: CheckoutPurchaseRow }): Promise<CheckoutDiscountAdmission | null> {
  const row = await runtime.repo.checkout.readAdmission({ purchase });
  const saved = row?.checkoutContext;
  const original = toPurchase(purchase);
  if (row && (canonical(JSON.parse(row.requestPayload)) !== canonical(JSON.parse(purchase.requestPayload))
    || canonical(row.snapshot) !== canonical(purchase.discountSnapshot)
    || (saved && (canonical(saved.target) !== canonical(original.target) || saved.actorId !== original.actorId
      || canonical(saved.scope) !== canonical({ provider: purchase.providerScope.provider, accountId: purchase.providerScope.accountId, mode: purchase.providerScope.mode })
      || canonical(saved.productRef) !== canonical(original.productRef) || saved.productId !== original.binding.productId
      || saved.priceId !== original.binding.priceId || canonical(saved.price) !== canonical(original.binding.verifiedPrice)
      || saved.quantity !== original.quantity || (purchase.customerId !== null && saved.customerId !== undefined && saved.customerId !== purchase.customerId))))) {
    throw new ActionError("billing_request_conflict", "discount_admission_conflict");
  }
  return row ?? null;
}

export function assertCheckoutLink({ purchase, admission, link }: { purchase: CheckoutPurchaseRow; admission: CheckoutDiscountAdmission | null; link: CheckoutLink }): void {
  const compatible = ({ current, next }: { current: string | null; next: string | null }) => next === null || current === null || current === next;
  if (!link.sessionId || !compatible({ current: purchase.checkoutSessionId, next: link.sessionId })
    || !compatible({ current: purchase.customerId, next: link.customerId }) || !compatible({ current: purchase.subscriptionId, next: link.subscriptionId })
    || !compatible({ current: purchase.subscriptionItemId, next: link.subscriptionItemId })) {
    throw new ActionError("billing_provider_object_mismatch", "checkout_link_conflict");
  }
  if (admission?.providerObjectId && admission.providerObjectId !== link.sessionId) {
    throw new ActionError("billing_provider_object_mismatch", "discount_provider_link_conflict");
  }
  if (admission && (admission.scopeKey !== targetFields(purchase.target).scopeKey || admission.requestKey !== `native:${purchase.requestKey}`
    || canonical(JSON.parse(admission.requestPayload)) !== canonical(JSON.parse(purchase.requestPayload))
    || canonical(admission.snapshot) !== canonical(purchase.discountSnapshot))) {
    throw new ActionError("billing_request_conflict", "discount_admission_conflict");
  }
}

export async function linkOriginalCheckout({ purchase, admission, link, runtime }: {
  purchase: CheckoutPurchaseRow; admission: CheckoutDiscountAdmission | null; link: CheckoutLink; runtime: CommerceRuntime;
}): Promise<CheckoutPurchaseRow> {
  assertCheckoutLink({ purchase, admission, link });
  const row = await runtime.repo.checkout.linkCheckout({ purchase, admission, link, now: runtime.now });
  if (!row || row.checkoutSessionId !== link.sessionId) {
    throw new ActionError("billing_provider_object_mismatch", "checkout_link_conflict");
  }
  return row;
}

export function originalCheckoutReturnUrl(row: CheckoutPurchaseRow): string {
  const purchase = toPurchase(row);
  const original: unknown = JSON.parse(row.requestPayload);
  if (typeof original !== "object" || original === null || !("returnUrl" in original) || typeof original.returnUrl !== "string"
    || !("target" in original) || canonical(original.target) !== canonical(purchase.target)
    || !("actorId" in original) || original.actorId !== row.actorId || !("requestKey" in original) || original.requestKey !== row.requestKey
    || !("productRef" in original) || canonical(original.productRef) !== canonical(purchase.productRef)
    || !("quantity" in original) || original.quantity !== row.quantity
    || row.providerScope.provider !== purchase.binding.provider || row.providerScope.accountId !== purchase.binding.accountId || row.providerScope.mode !== purchase.binding.mode
    || canonical(purchase.binding.productRef) !== canonical(purchase.productRef)) {
    throw new ActionError("billing_request_conflict", "checkout_original_request_mismatch");
  }
  return original.returnUrl;
}
