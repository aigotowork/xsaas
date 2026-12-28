import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { purchaseQuerySchema, purchaseLookupSchema, paymentFactQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";
import type { PurchaseQueryInput, PurchaseLookupInput, PaymentFactQueryInput, PurchaseQueryRecord } from "./commerce-contracts";
export async function listAdminPurchases({ input, runtime }: { input: PurchaseQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listPurchases({ input: purchaseQuerySchema.parse(input), now: runtime.now });
}
export async function getAdminPurchase({ input, runtime }: { input: PurchaseLookupInput; runtime: CommerceRuntime }): Promise<PurchaseQueryRecord | null> {
  const parsed = purchaseLookupSchema.parse(input);
  const page = await listAdminPurchases({ input: { ...parsed, page: { limit: 1 } }, runtime });
  return page.items[0] ?? null;
}
export async function listAdminPaymentFacts({ input, runtime }: { input: PaymentFactQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listPaymentFacts({ input: paymentFactQuerySchema.parse(input), now: runtime.now });
}
