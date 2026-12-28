/** @aiPurpose Select the product workspace mode and project the canonical workspace identity types. */
import type { WorkspaceMode } from "@xsaas/saas-server/modules/workspaces/model/contracts.ts";

export type { WorkspaceMode, WorkspaceKind } from "@xsaas/saas-server/modules/workspaces/model/contracts.ts";

// Both modes provision personal ownership; this controls new shared collaboration.
export const WORKSPACE_MODE: WorkspaceMode = "teams";
