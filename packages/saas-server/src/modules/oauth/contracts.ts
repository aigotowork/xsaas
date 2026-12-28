/** Native OAuth capabilities. Protocol validation and token storage remain provider-owned. */

import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { AdminScope, GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";

export interface OAuthAuthorizationRequest {
  responseType: string;
  clientId: string;
  redirectUri: string;
  scope: string[];
  state: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  resource?: string | string[];
  issuer?: string;
}

export interface OAuthClientIdentity {
  clientId: string;
  clientName?: string;
  logoUri?: string;
  redirectUris: string[];
  tokenEndpointAuthMethod: string;
}

export interface ConsentRequest {
  authRequest: OAuthAuthorizationRequest;
  clientInfo: OAuthClientIdentity;
  clientName: string | null;
  logoUri: string | null;
  isVerified: boolean;
  /** Scopes that will actually be granted — already clamped for unverified clients. */
  grantedScopes: GrantedScope[];
  /** Requested scopes the clamp (or an unknown name) removed; shown so consent stays honest. */
  droppedScopes: string[];
  /** Copy for every internal scope this request names: the consent screen cannot read the catalog. */
  adminScopeDescriptions: Record<string, string>;
  /**
   * The internal scopes verifying this client would unlock, or null when there is nothing to offer.
   * Non-null only when an admin is looking at an unverified client that asked for them, so the
   * screen offers verification inline instead of sending them to `/admin/oauth-apps`.
   */
  adminScopesToVerify: AdminScope[] | null;
  /** Host of the callback the code would be delivered to — the strongest anti-phishing signal. */
  redirectHost: string | null;
  /** Set when the client identifies itself by a Client ID Metadata Document URL (domain-bound). */
  cimdHost: string | null;
  /** The id itself, shown for a DCR client because it has no domain to show instead. */
  clientId: string;
  /** The code lands on this device, so the app that opened the page is the one that receives it. */
  isLoopbackRedirect: boolean;
}

export interface ConnectedApp {
  grantId: string;
  clientId: string;
  name: string | null;
  logoUri: string | null;
  isVerified: boolean;
  scopes: string[];
  /** Original consent time in milliseconds, falling back to provider creation time. */
  grantedAt: number | null;
}

export interface GrantCapSelection {
  replaced: ConnectedApp[];
  evicted: ConnectedApp[];
}

export interface OAuthClientRenewalResult {
  renewed: number;
  missing: number;
  failed: number;
}

/** Trusted callers prove ownership/admin authority before using explicit-user operations. */
export interface OAuthGrants {
  revokeAllOAuthGrantsForUser(input: { userId: string }): Promise<number>;
  listConnectedApps(): Promise<ConnectedApp[]>;
  listConnectedAppsForUser(input: { userId: string }): Promise<ConnectedApp[]>;
  revokeConnectedApp(input: { grantId: string }): Promise<void>;
  /** Foreign grant ids are a no-op. Provider revocation precedes cache deletion. */
  revokeConnectedAppForUser(input: { grantId: string; userId: string }): Promise<void>;
  /** Role demotion cleanup; no authorization of its own, same bounded listing/revocation. */
  revokeInternalOAuthGrantsForUser(input: { userId: string }): Promise<number>;
}

export interface OAuthConsent {
  /** Read only; reparse at action time. Only a caller-proven live admin sets isAdmin. */
  resolveConsentRequest(input: { authQuery: string; isAdmin?: boolean }): Promise<ConsentRequest>;
  persistApprovedOAuthApp(consent: ConsentRequest): Promise<void>;
  /** Existing verification targets must not gain an approval retention timestamp. */
  ensureOAuthAppRecord(consent: ConsentRequest): Promise<void>;
  /** Mint durably before best-effort cap cleanup. Uses server time and identity from caller. */
  approveConsent(input: { consent: ConsentRequest; userId: string }): Promise<{ redirectTo: string }>;
}

/** Guarded by browser/admin API entrypoints; no implicit request or bearer scope. */
export interface OAuthAppAdministration {
  listOAuthApps(input: { page: number; pageSize: number }): Promise<{ apps: OAuthAppSummary[]; totalCount: number }>;
  setOAuthAppVerified(input: { clientId: string; isVerified: boolean }): Promise<OAuthAppSummary | null>;
  /** Provider cascade must finish before the mirror is removed. */
  deleteOAuthApp(input: { clientId: string }): Promise<void>;
}

/** Task clock is supplied explicitly at composition; each sweep retains bounded provider work. */
export interface OAuthMaintenance {
  renewVerifiedOAuthClients(): Promise<OAuthClientRenewalResult>;
  purgeExpiredOAuthData(): Promise<{ mirrorsPruned: number; providerSweepComplete: boolean }>;
  pruneExpiredUnverifiedCimdOAuthApps(): Promise<{ mirrorsPruned: number; retentionEnabled: boolean }>;
}

export interface OAuthService extends OAuthGrants, OAuthConsent, OAuthAppAdministration, OAuthMaintenance {
  /** Response-boundary bookkeeping; failures are logged and do not fail registration. */
  mirrorDcrRegistration(body: unknown): Promise<void>;
}

/** Set by `resolveExternalToken`; never persisted, so the resolved principal can ride along. */
export interface ApiKeyBearerProps {
  credentialKind: "api-key";
  principal: ApiPrincipal;
}

/**
 * Stamped at consent (`completeAuthorization`) and re-stamped per access token by the token
 * exchange callback. Deliberately minimal — permissions come from a user/team snapshot cached in
 * KV under a TTL and purged on session refresh or revocation, never from the grant itself.
 */
export interface OAuthBearerProps {
  credentialKind: "oauth-grant";
  userId: string;
  clientId: string;
  /** Added by the token exchange callback: the grant and the scopes of *this* access token. */
  grantId?: string;
  /** Raw as the provider stored them; validated against the catalog where the principal is built. */
  scopes?: string[];
}

/**
 * Resolve validated provider props using current credential authority; null refuses admission.
 * API-key state failures propagate, and OAuth grant generation/TTL checks remain resolver-owned.
 * The callback retains no request identity; every invocation resolves the supplied props anew.
 */
export interface BearerPrincipalResolver {
  (props: unknown): Promise<ApiPrincipal | null>;
}

import type { OAuthAppSummary } from "./model";
export type { OAuthAppSummary, UpsertOAuthAppParams } from "./model";

export type { OAuthRegistrationSource } from "./model";
