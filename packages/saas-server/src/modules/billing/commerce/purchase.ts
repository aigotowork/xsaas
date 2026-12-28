/** @aiPurpose Strip internal original-request authority from the public purchase projection. */
import type { PurchaseSnapshot } from "../model/index";
import type { Purchase } from "./contracts";
export function toPurchase({ requestPayload: __request, reason: __reason, updatedAt: __updated, providerScope: __scope, ...purchase }: PurchaseSnapshot): Purchase {
  return purchase;
}
