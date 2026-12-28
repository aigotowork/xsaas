import { oc, type Route } from "@orpc/contract";
import { API_V1_BASE_PATH } from "./policy.ts";
import type { ApiOperationAudience } from "@xsaas/saas-server/runtime/operation/audience.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { ProblemCode } from "@xsaas/saas-server/runtime/operation/errors.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { OperationActionPolicy, OperationHttpPolicy, OperationRateLimitPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";

export interface PublicOperationPolicy extends OperationRateLimitPolicy, OperationActionPolicy {
  http?: OperationHttpPolicy;
  auth: "bearer" | "none";
  scope: ApiScope | null;
  audience: ApiOperationAudience;
  /** Browser session requirements; bearer scope/audience still apply only to machine credentials. */
  sessionAuth?: "required" | "verified";
  errorDescriptions?: Partial<Record<ProblemCode, string>>;
}
interface OperationOptions<Input extends z.ZodType, Output extends z.ZodType> extends Omit<Route, "outputStructure"> {
  basePath?: NonNullable<Route["path"]>;
  http?: OperationHttpPolicy;
  operationId: string;
  path: NonNullable<Route["path"]>;
  method: NonNullable<Route["method"]>;
  input: Input;
  output: Output;
  serverAction: PublicOperationPolicy["serverAction"];
  browserAction?: PublicOperationPolicy["browserAction"];
  rateLimit?: PublicOperationPolicy["rateLimit"];
  rateLimitKey?: PublicOperationPolicy["rateLimitKey"];
  errorDescriptions?: PublicOperationPolicy["errorDescriptions"];
}

type PublicOperationOptions<Input extends z.ZodType, Output extends z.ZodType> = OperationOptions<Input, Output> & (
  | { auth?: "bearer"; scope: ApiScope | null; audience: ApiOperationAudience; sessionAuth?: PublicOperationPolicy["sessionAuth"] }
  | { auth: "none"; scope?: never; audience?: never; sessionAuth?: never }
) & (
  | { serverAction: false }
  | { serverAction: string; auth: "none" }
  | { serverAction: string; sessionAuth: NonNullable<PublicOperationPolicy["sessionAuth"]> }
);

const base = oc.$meta<PublicOperationPolicy>({ auth: "bearer", scope: null, audience: "account", serverAction: false });

export function publicOperation<Input extends z.ZodType, Output extends z.ZodType>({ auth = "bearer", scope = null, audience = "any", serverAction, browserAction, rateLimit, rateLimitKey, sessionAuth, errorDescriptions, http, input, output, path, basePath = API_V1_BASE_PATH, inputStructure = "detailed", ...route }: PublicOperationOptions<Input, Output>) {
  return base.meta({ auth, scope, audience, serverAction, browserAction, rateLimit, rateLimitKey, sessionAuth, errorDescriptions, http })
    .route({ ...route, path: `${basePath}${path}`, inputStructure })
    .input(input).output(output);
}
