import { type } from "@orpc/contract";
import { browserOperation } from "../browser-operation";
import { teamBillingSchema } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";
import type { WorkspaceReads } from "@xsaas/saas-server/modules/teams/index.ts";

/** Existing workspace read models retain their native values across both SPA entries. */
export const workspaceReadContract = {
  getTeamManagementView: browserOperation({ operationId: "getTeamManagementView", serverAction: "workspaces", auth: "verified", input: teamBillingSchema, output: type<Awaited<ReturnType<WorkspaceReads["getTeamManagementView"]>>>() }),
  getWorkspaceBillingView: browserOperation({ operationId: "getWorkspaceBillingView", serverAction: "workspaces", auth: "verified", input: teamBillingSchema, output: type<Awaited<ReturnType<WorkspaceReads["getWorkspaceBillingView"]>>>() }),
  getBillingCatalogOffers: browserOperation({ operationId: "getBillingCatalogOffers", serverAction: "billing", browserAction: false, auth: "verified", input: teamBillingSchema, output: type<Awaited<ReturnType<WorkspaceReads["getBillingCatalogOffers"]>>>() }),
  getTeamApiKeys: browserOperation({ operationId: "getTeamApiKeys", serverAction: "workspaces", auth: "verified", input: teamBillingSchema, output: type<Awaited<ReturnType<WorkspaceReads["getTeamApiKeys"]>>>() }),
};

export type { WorkspaceReads } from "@xsaas/saas-server/modules/teams/index.ts";
