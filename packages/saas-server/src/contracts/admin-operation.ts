import { oc, type Route } from "@orpc/contract";
import { ADMIN_API_BASE_PATH } from "./policy.ts";
import type { AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { ProblemCode } from "@xsaas/saas-server/runtime/operation/errors.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { OperationActionPolicy, OperationRateLimitPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";

export interface AdminOperationPolicy extends OperationRateLimitPolicy, OperationActionPolicy {
  auth: "admin";
  /** Native read procedures are also available to a live administrator's cookie workspace. */
  browserHttp?: boolean;
  scope: AdminScope;
  errorDescriptions?: Partial<Record<ProblemCode, string>>;
}
interface AdminOperationOptions<Input extends z.ZodType, Output extends z.ZodType> extends Omit<AdminOperationPolicy, "auth">, Omit<Route, "inputStructure" | "outputStructure"> {
  operationId: string;
  path: NonNullable<Route["path"]>;
  method: NonNullable<Route["method"]>;
  input: Input;
  output: Output;
}
const base = oc.$meta<AdminOperationPolicy>({ auth: "admin", scope: "admin:read", serverAction: false });
export function adminOperation<Input extends z.ZodType, Output extends z.ZodType>({ scope, serverAction, browserAction, browserHttp, rateLimit, rateLimitKey, errorDescriptions, input, output, path, ...route }: AdminOperationOptions<Input, Output>) {
  return base.meta({ auth: "admin", scope, serverAction, browserAction, browserHttp: browserHttp ?? (route.method === "GET"), rateLimit, rateLimitKey, errorDescriptions })
    .route({ ...route, path: `${ADMIN_API_BASE_PATH}${path}`, inputStructure: "detailed" })
    .input(input).output(output);
}
