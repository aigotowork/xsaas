/** @aiPurpose Native live administrator identity and credential admission capabilities. */
import type { AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";

/** @aiPurpose Recheck current staff authority rather than trusting a credential snapshot. @aiUsage Request scoped; explicit principals support MCP admission before ambient context exists. */
export interface AdminIdentity {
  isLiveAdmin(input: { userId: string }): Promise<boolean>;
  assertPrincipal(input: { scope: AdminScope; principal?: ApiPrincipal }): Promise<ApiPrincipal>;
  assertAnyPrincipal(input: { principal?: ApiPrincipal }): Promise<ApiPrincipal>;
}
