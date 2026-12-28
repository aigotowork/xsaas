import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { billingObjectLookupSchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";
import type { BillingObjectLookupInput, BillingObjectReference } from "./commerce-contracts";
import { listAdminPurchases } from "./commerce";
export async function lookupBillingObject({ input, runtime }: { input: BillingObjectLookupInput; runtime: CommerceRuntime }) {
  billingObjectLookupSchema.parse(input);
  if (input.selector.kind === "provider") {
    const page = await listAdminPurchases({ input: { scope: input.scope, page: input.page, time: input.time, provider: input.selector.object }, runtime });
    return { ...page, coverage: { ...page.coverage, complete: false, limitations: ["only_persisted_provider_links", "legacy_provider_scope_unverified"] },
      items: page.items.map(({ purchase }): BillingObjectReference => ({ kind: "purchase", id: purchase.id, target: purchase.target, purchaseId: purchase.id })) };
  }
  return runtime.repo.queries.lookupLocal({ input, now: runtime.now });
}
