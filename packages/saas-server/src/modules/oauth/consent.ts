import "server-only";

import type { OAuthAuthorizationRequest as AuthRequest, ConsentRequest, OAuthConsent } from "./contracts";
import type { OAuthServiceDependencies } from "./ports";

import { clampAdminScopesForConsent, describeAdminScopes, requestedAdminScopes, type GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { clampScopesForClient } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { getDiscoveredOAuthAppRegistrationSource, isCimdClientId, isLoopbackHost } from "./protocol/client-identity";
function urlOf(value: string | undefined): URL | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function hostOf(value: string | undefined): string | null {
  return urlOf(value)?.host ?? null;
}

export function createConsent({ provider, repo, authorizeUrl }: OAuthServiceDependencies): Omit<OAuthConsent, "approveConsent"> {
  // `parseAuthRequest` only reads the query string, so rebuilding the URL against SITE_URL is
  // equivalent to handing it the original request — and keeps the page free of header plumbing.
  function toAuthorizeRequest(authQuery: string): Request {
    return new Request(`${authorizeUrl}?${authQuery}`);
  }

  // Resolves everything the consent screen and the approve action both need. Called twice per
  // approval on purpose: the action never trusts the browser's copy of the scopes, it re-derives
  // them (including the unverified-client clamp) from the re-validated authorization request.
  async function resolveConsentRequest({
    authQuery,
    isAdmin = false,
  }: {
    authQuery: string;
    /**
     * Whether the signed-in user is a live admin, decided by the caller from its own session — never
     * from the authorization request, so a client cannot influence how its consent is treated.
     * Defaults to false: a caller that has not established this must not accidentally widen a grant.
     */
    isAdmin?: boolean;
  }): Promise<ConsentRequest> {
    const helpers = provider;
    // Throws for an unknown client or a redirect URI the client did not register.
    const authRequest = await helpers.parseAuthRequest(toAuthorizeRequest(authQuery));

    const [clientInfo, app] = await Promise.all([
      helpers.lookupClient(authRequest.clientId),
      repo.getOAuthAppByClientId(authRequest.clientId),
    ]);

    if (!clientInfo) {
      throw new Error("Unknown OAuth client");
    }

    const redirectUrl = urlOf(authRequest.redirectUri);
    const isVerified = Boolean(app?.verifiedAt);

    const askedForAdminScopes = requestedAdminScopes(authRequest.scope);

    // Two catalogs, two clamps, deliberately not merged: the public one is the whole of what a
    // non-admin can ever approve, and the internal one adds nothing unless both its conditions hold.
    const grantedScopes: GrantedScope[] = [
      ...clampScopesForClient({ requestedScopes: authRequest.scope, isVerified }),
      ...clampAdminScopesForConsent({
        requestedScopes: authRequest.scope,
        isVerified,
        isAdmin,
      }),
    ];

    return {
      authRequest,
      clientInfo,
      clientName: app?.name ?? clientInfo.clientName ?? null,
      logoUri: app?.logoUri ?? clientInfo.logoUri ?? null,
      isVerified,
      grantedScopes,
      droppedScopes: authRequest.scope.filter(
        (scope) => !grantedScopes.includes(scope as GrantedScope),
      ),
      adminScopeDescriptions: describeAdminScopes(askedForAdminScopes),
      adminScopesToVerify:
        isAdmin && !isVerified && askedForAdminScopes.length > 0 ? askedForAdminScopes : null,
      redirectHost: hostOf(authRequest.redirectUri),
      cimdHost: isCimdClientId(authRequest.clientId) ? hostOf(authRequest.clientId) : null,
      clientId: authRequest.clientId,
      isLoopbackRedirect: isLoopbackHost(redirectUrl?.hostname ?? ""),
    };
  }

  // The only write on the consent path: resolving a request stays a pure query, so rendering the
  // screen or denying it never mirrors a client. CIMD has no provider-side client record, so its D1
  // identity is created only once an authenticated user approves. Re-approval refreshes updatedAt,
  // which is the retention proof that a fixed-lifetime grant may still exist. For DCR this doubles as
  // the backstop for a registration whose response-boundary mirror was missed.
  async function persistApprovedOAuthApp(consent: ConsentRequest): Promise<void> {
    const registrationSource = getDiscoveredOAuthAppRegistrationSource(
      consent.authRequest.clientId,
    );

    if (registrationSource === "cimd") {
      await repo.correctLegacyCimdOAuthAppSources([consent.authRequest.clientId]);
    }

    await repo.upsertOAuthApp({
      clientId: consent.authRequest.clientId,
      name: consent.clientInfo.clientName,
      logoUri: consent.clientInfo.logoUri,
      redirectUris: consent.clientInfo.redirectUris,
      tokenEndpointAuthMethod: consent.clientInfo.tokenEndpointAuthMethod,
      registrationSource,
    });
  }

  // What the verify path needs, and no more: a CIMD client has no D1 row until someone approves it,
  // so verification would have nothing to mark. An existing row is left untouched, because the
  // `updatedAt` refresh above is the retention proof of an approval, and a verify click is not one.
  async function ensureOAuthAppRecord(consent: ConsentRequest): Promise<void> {
    const existing = await repo.getOAuthAppByClientId(consent.authRequest.clientId);

    if (existing) {
      return;
    }

    await persistApprovedOAuthApp(consent);
  }

  return { resolveConsentRequest, persistApprovedOAuthApp, ensureOAuthAppRecord };
}

// Denial is an OAuth-protocol answer, not an error page: the client is redirected back with
// `access_denied` so it can stop waiting instead of hanging on an abandoned browser tab.
export function buildDenialRedirect(authRequest: AuthRequest): string | null {
  if (!authRequest.redirectUri) {
    return null;
  }

  const url = new URL(authRequest.redirectUri);
  url.searchParams.set("error", "access_denied");
  url.searchParams.set("error_description", "The user denied the authorization request.");
  if (authRequest.state) {
    url.searchParams.set("state", authRequest.state);
  }

  return url.toString();
}
