/** @aiPurpose Bind selected workspace and native dashboard invitation operations to the existing domain rules. */
import "server-only";
import { implement } from "@orpc/server";
import { workspaceBrowserContract } from "@xsaas/saas-server/contracts/browser/workspaces.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { WorkspaceOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
import { workspaceSelectionRouter } from "./workspace-selection";

const implementation = implement(workspaceBrowserContract).$context<WorkspaceOperationContext & { operation: OperationContext }>().use(operationMiddleware);

export const workspaceBrowserRouter = implementation.router({
  ...workspaceSelectionRouter,
  acceptInvitation: implementation.acceptInvitation.handler(async ({ input, context }) => {
    return context.teams.acceptTeamInvitationById({ invitationId: input.invitationId, analytics: await context.getTeamAnalyticsAttribution() });
  }),
  getPendingInvitationsForCurrentUser: implementation.getPendingInvitationsForCurrentUser.handler(({ context }) => context.teams.getPendingInvitationsForCurrentUser()),
});
