/** Fieldnotes selects only personal workspaces. */
import type { WorkspaceMode } from "@xsaas/saas-server/modules/workspaces/model/contracts.ts";

export type { WorkspaceMode, WorkspaceKind } from "@xsaas/saas-server/modules/workspaces/model/contracts.ts";
export const WORKSPACE_MODE: WorkspaceMode = "personal";
