import "server-only";
import { implement } from "@orpc/server";
import { oauthConsentContract } from "@xsaas/saas-server/contracts/browser/oauth-consent.ts";
import { requireOperationCookieSession, operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";
import { buildDenialRedirect, type OAuthService } from "@xsaas/saas-server/modules/oauth/index.ts";

const implementation = implement(oauthConsentContract).$context<OAuthConsentContext>().use(operationMiddleware);

export const oauthConsentRouter = implementation.router({
  // Returns the URL to send the browser to rather than redirecting itself: the destination is the
  // third-party client's callback, which `next/navigation`'s redirect cannot leave the app for.
  decideConsent: implementation.decideConsent.handler(async ({ input, context }) => {
    const session = await requireOperationCookieSession({ operation: context.operation });
    // The session carries a role snapshot, so a demotion made straight in D1 would still widen
    // this grant. Re-read the live role, the same rule the internal API applies per request.
    const consent = await context.oauth.resolveConsentRequest({
      authQuery: input.authQuery,
      isAdmin: await context.adminIdentity.isLiveAdmin({ userId: session.userId }),
    });

    if (input.decision === "deny") {
      const redirectTo = buildDenialRedirect(consent.authRequest);
      if (!redirectTo) {
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.OAuth.errorMissingRedirect" });
      }

      return { redirectTo };
    }

    // OAuthService owns durable authorization and best-effort grant-cap cleanup.
    return context.oauth.approveConsent({ consent, userId: session.userId });
  }),
  // Revalidate the request's client ID. Create a missing CIMD app before marking it verified;
  // it has no provider-side record until someone approves it.
  verifyConsentClient: implementation.verifyConsentClient.handler(async ({ input, context }) => {
    // `requireAdmin` proves the session; the live read proves the role is still admin right now.
    const session = await requireOperationCookieSession({ operation: context.operation });

    if (!session || !(await context.adminIdentity.isLiveAdmin({ userId: session.userId }))) {
      throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
    }

    const consent = await context.oauth.resolveConsentRequest({ authQuery: input.authQuery, isAdmin: true });

    await context.oauth.ensureOAuthAppRecord(consent);
    await context.oauth.setOAuthAppVerified({ clientId: consent.authRequest.clientId, isVerified: true });

    return { clientId: consent.authRequest.clientId };
  }),
});

interface OAuthConsentContext {
  operation: OperationContext;
  oauth: OAuthService;
  adminIdentity: AdminIdentity;
}
