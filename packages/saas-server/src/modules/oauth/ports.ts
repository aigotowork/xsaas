import type { OAuthAppRepo } from "@xsaas/saas-server/modules/oauth/repository/index.ts";
import type { OAuthAuthorizationRequest, OAuthClientIdentity } from "./contracts";

/** Provider adapter retains complete parsed PKCE/resource/issuer fields without reconstructing them. */
export interface OAuthProvider {
  parseAuthRequest(request: Request): Promise<OAuthAuthorizationRequest>;
  lookupClient(clientId: string): Promise<OAuthClientIdentity | null>;
  listUserGrants(input: { userId: string; cursor?: string; limit: number }): Promise<{
    items: Array<{ id: string; clientId: string; scope: string[]; metadata: unknown; createdAt: number }>;
    cursor?: string;
  }>;
  revokeGrant(input: { grantId: string; userId: string }): Promise<void>;
  completeAuthorization(input: {
    request: OAuthAuthorizationRequest;
    userId: string;
    scope: string[];
    props: { credentialKind: "oauth-grant"; userId: string; clientId: string };
    metadata: { createdAt: number; clientNameAtConsent: string | null };
  }): Promise<{ redirectTo: string }>;
  renewClient(clientId: string): Promise<boolean>;
  deleteClient(clientId: string): Promise<void>;
  purgeExpiredData(input: { batchSize: number }): Promise<{ done: boolean }>;
}

export interface OAuthAccess {
  requireVerifiedUser(): Promise<string>;
}

/** One request/task repo; SQL predicates, parameter chunks and guarded writes stay atomic here. */

export interface OAuthServiceDependencies {
  provider: OAuthProvider;
  repo: OAuthAppRepo;
  access: OAuthAccess;
  deleteGrantCache(input: { grantId: string }): Promise<void>;
  now(): Date;
  /** Absolute authorize URL owned by application configuration. */
  authorizeUrl: string;
}
