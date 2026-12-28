/** @aiPurpose Declare trusted personal workspace provisioning. */
import type { Workspace, PersonalWorkspaceOwner } from "./model/index";
import type { PersonalWorkspaceRepo } from "@xsaas/saas-server/modules/workspaces/repository/index.ts";

/** @aiPurpose Provision the sole personal tenant of an eligible identity. @aiUsage Trusted session hydration/onboarding only; API-key admission must never call this. Ineligible users return null; malformed existing ownership throws, and unknown storage outcomes propagate. */
export interface PersonalWorkspaceService {
  /** An owner supplied by native session hydration must be authoritative in this invocation. */
  ensurePersonalWorkspace(input: { userId: string; owner?: PersonalWorkspaceOwner }): Promise<Workspace | null>;
}

export interface PersonalWorkspaceDependencies {
  repo: PersonalWorkspaceRepo;
  now: () => Date;
  randomId: () => string;
  randomHex: (bytes: number) => string;
}
