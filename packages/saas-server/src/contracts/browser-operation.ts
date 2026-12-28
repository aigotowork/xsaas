import { oc, type AnySchema, type Route } from "@orpc/contract";
import type { OperationActionPolicy, OperationHttpPolicy, OperationRateLimitPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

export interface BrowserOperationPolicy extends OperationRateLimitPolicy, OperationActionPolicy {
  auth: "none" | "session" | "verified" | "admin";
  /** Select private cookie RPC without requiring a framework Action or a REST address. */
  browserHttp?: boolean;
  capability?: "cms";
  http?: OperationHttpPolicy;
}

interface BrowserOperationOptions<Input extends z.ZodType, Output extends AnySchema> extends BrowserOperationPolicy {
  operationId: string;
  input: Input;
  output: Output;
  path?: Route["path"];
  method?: Route["method"];
  inputStructure?: Route["inputStructure"];
}

const base = oc.$meta<BrowserOperationPolicy>({ auth: "none", serverAction: "" });

export function browserOperation<Input extends z.ZodType, Output extends AnySchema>({ operationId, input, output, path, method, inputStructure = "compact", ...policy }: BrowserOperationOptions<Input, Output>) {
  return base.meta(policy).route({ operationId, path, method, inputStructure }).input(input).output(output);
}
