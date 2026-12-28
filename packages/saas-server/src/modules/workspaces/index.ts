/** @aiPurpose Expose tenant meaning and trusted personal provisioning. */
export type { Workspace, PersonalWorkspaceOwner } from "./model/index";
export type { PersonalWorkspaceService, PersonalWorkspaceDependencies } from "./contracts";
export { createPersonalWorkspaceService } from "./personal-workspace";
