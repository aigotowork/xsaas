import "server-only";
import { implement } from "@orpc/server";
import { identityContract } from "@xsaas/saas-server/contracts/browser/identity.ts";
import type { ApplicationAnalytics } from "@xsaas/saas-server/composition/analytics/contracts.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { operationMiddleware } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { AuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import { passwordIdentityRouter } from "./password-identity";
import type { TeamService } from "@xsaas/saas-server/modules/teams/index.ts";

import { registrationIdentityRouter, type RegistrationContext } from "./registration-identity";

export { registrationIdentityRouter };

const implementation = implement(identityContract).$context<IdentityContext>().use(operationMiddleware);

export const identityRouter = implementation.router({
  ...passwordIdentityRouter,
  ...registrationIdentityRouter,
  acceptTeamInvite: implementation.acceptTeamInvite.handler(async ({ input, context }) => {
    try {
      return await context.teams.acceptTeamInvitationByToken({ token: input.token, analytics: await context.analytics.request.readActionAttribution() });
    } catch (error) {
      console.error("Error accepting team invitation:", error);
      if (error instanceof ActionError) {
        throw error;
      }
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Auth.TeamInvite.errorUnexpected" });
    }
  }),
});

interface IdentityContext extends RegistrationContext {
  auth: AuthServer;
  teams: TeamService;
  analytics: ApplicationAnalytics;
}
