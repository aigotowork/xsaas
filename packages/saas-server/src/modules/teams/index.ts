/** @aiPurpose Expose team services and domain values independently of persistence. */
export type { TeamSummary, TeamActor, ActiveTeamMembership, TeamRoleSummary, RoleBearingMembership, TeamMember, PendingTeamInvitation, TeamMemberManagementData, PendingUserInvitation, RenamedTeam } from "./model/index";
export type { TeamService, TeamAdministration, CreateTeamInput, InviteUserToTeamInput, InvitationAcceptance, TeamSelection, TeamOperationContext, WorkspaceOperationContext, TeamAccess, TeamEffects, TeamInvitationCollaborators, TeamServiceDependencies, TeamAdministrationDependencies } from "./contracts";
export { createTeamService } from "./service";
export { createTeamAdministration } from "./administration";
export type { WorkspaceReads, TeamManagementView, WorkspaceBillingView, BillingCatalogOffers, TeamApiKeysView } from "./browser-read-contracts";
