/** @aiPurpose Bind the native password/session subgroup without installing unrelated capabilities. */
import "server-only";
import { implement } from "@orpc/server";
import { passwordIdentityContract } from "@xsaas/saas-server/contracts/browser/password-identity.ts";
import type { ApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/contracts.ts";
import type { AuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import type { AuthActions } from "@xsaas/saas-server/modules/identity/auth/contracts.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertPasswordAuthResponse } from "@xsaas/saas-server/modules/identity/auth/password-response.ts";
import { signInWithPassword } from "@xsaas/saas-server/modules/identity/auth/password-sign-in.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(passwordIdentityContract).$context<PasswordIdentityContext>().use(operationMiddleware);

export const passwordIdentityRouter = implementation.router({
  signIn: implementation.signIn.handler(async ({ input, context }) => {
    const readSessionHeaders = context.operation.getRequestHeaders;
    if (!readSessionHeaders) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Errors.unexpected" });
    }
    return signInWithPassword({ ...input,
      analytics: await context.analytics?.request.readAccountWorkspaceAttribution({ userId: null }),
      accountWorkspace: context.analytics?.accountWorkspace,
      authActions: context.authActions, auth: context.auth.api, readSessionHeaders,
      clientIp: await context.operation.getClientIp?.() ?? null,
    });
  }),
  signOut: implementation.signOut.handler(async ({ context }) => {
    await assertPasswordAuthResponse({ response: await context.authActions.call({ path: "/sign-out" }) });
    return { success: true };
  }),
});

interface PasswordIdentityContext {
  operation: OperationContext;
  auth: AuthServer;
  authActions: AuthActions;
  /** Absent when the application does not install analytics; never a success-shaped stub. */
  analytics?: Pick<ApplicationAnalytics, "request" | "accountWorkspace">;
}
