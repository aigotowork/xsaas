import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { billingAuditQuerySchema, type BillingAuditQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
export async function queryBillingAudit({ input, runtime }: { input: BillingAuditQuery; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listAudit({ input: billingAuditQuerySchema.parse(input), now: runtime.now });
}
