import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { billingExceptionQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import type { BillingExceptionQuery } from "./contracts";
import { selectBillingExceptionRule } from "./selector";
export async function queryBillingExceptions({ input: raw, runtime }: { input: BillingExceptionQuery; runtime: CommerceRuntime }) {
  const input = billingExceptionQuerySchema.parse(raw);
  return runtime.repo.queries.listExceptions({ input, rule: selectBillingExceptionRule(input), now: runtime.now });
}
