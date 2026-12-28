import type { OAuthGrants, ConnectedApp } from "@xsaas/saas-server/modules/oauth/index.ts";

/** Browser management requires admin before resolving the verified owner identity. */
export interface AdminOAuthGrants {
  listAdminOAuthGrants(): Promise<ConnectedApp[]>;
  revokeAdminOAuthGrant(input: { grantId: string }): Promise<void>;
}

export interface AdminOAuthGrantsDependencies {
  grants: OAuthGrants;
  requireAdmin(): Promise<unknown>;
  requireVerifiedUser(): Promise<string>;
}
