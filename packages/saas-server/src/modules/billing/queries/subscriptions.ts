import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { subscriptionQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";
import type { SubscriptionQueryInput } from "./commerce-contracts";
export async function listAdminSubscriptions({ input, runtime }: { input: SubscriptionQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listSubscriptions({ input: subscriptionQuerySchema.parse(input), now: runtime.now });
}
