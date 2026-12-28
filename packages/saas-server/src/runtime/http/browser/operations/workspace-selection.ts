/** @aiPurpose Reuse native live-cookie Team selection in the minimal browser subgroup. */
import "server-only";
import { implement } from "@orpc/server";
import { workspaceSelectionContract } from "@xsaas/saas-server/contracts/browser/workspace-selection.ts";
import type { TeamSelection } from "@xsaas/saas-server/modules/teams/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(workspaceSelectionContract).$context<{ operation: OperationContext; teamSelection: TeamSelection }>().use(operationMiddleware);

export const workspaceSelectionRouter = implementation.router({
  updateSelectedTeam: implementation.updateSelectedTeam.handler(({ input, context }) => context.teamSelection.updateSelectedTeam(input)),
});
