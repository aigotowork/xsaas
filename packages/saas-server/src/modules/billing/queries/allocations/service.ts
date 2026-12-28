import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { allocationQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import type { AllocationQueryInput } from "./contracts";
export async function listOperationAllocations({ input, runtime }: { input: AllocationQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listAllocations({ input: allocationQuerySchema.parse(input), now: runtime.now });
}
