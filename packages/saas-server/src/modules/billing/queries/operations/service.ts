import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { operationQuerySchema, operationLookupSchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import type { OperationQueryInput, OperationLookupInput, OperationDetail } from "./contracts";
export async function listAdminOperations({ input, runtime }: { input: OperationQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listOperations({ input: operationQuerySchema.parse(input), now: runtime.now });
}
export async function getAdminOperation({ input, runtime }: { input: OperationLookupInput; runtime: CommerceRuntime }): Promise<OperationDetail | null> {
  const operation = await runtime.repo.queries.getOperation({ input: operationLookupSchema.parse(input) });
  return operation ? { operation, meter: runtime.registry.getMeter(operation.meter), evaluatedAt: runtime.now, businessAdapter: "not_connected" } : null;
}
