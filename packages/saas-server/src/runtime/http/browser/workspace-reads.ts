import "server-only";

import { implement } from "@orpc/server";
import { workspaceReadContract, type WorkspaceReads } from "@xsaas/saas-server/contracts/browser/workspace-reads.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(workspaceReadContract).$context<{ operation: OperationContext; workspaceReads: WorkspaceReads }>().use(operationMiddleware);

/** Bind existing workspace projections after cookie admission; business access remains in the read capabilities. */
export const workspaceReadsRouter = implementation.router({
  getTeamManagementView: implementation.getTeamManagementView.handler(({ input, context }) => context.workspaceReads.getTeamManagementView(input)),
  getWorkspaceBillingView: implementation.getWorkspaceBillingView.handler(({ input, context }) => context.workspaceReads.getWorkspaceBillingView(input)),
  getBillingCatalogOffers: implementation.getBillingCatalogOffers.handler(({ input, context }) => context.workspaceReads.getBillingCatalogOffers(input)),
  getTeamApiKeys: implementation.getTeamApiKeys.handler(({ input, context }) => context.workspaceReads.getTeamApiKeys(input)),
});
