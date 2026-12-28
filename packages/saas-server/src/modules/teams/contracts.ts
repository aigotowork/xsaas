/** @aiPurpose Declare tenant collaboration capabilities and safe consumer projections. */
import type { TeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { AccountWorkspaceFact, AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/facts.ts";
import type { SessionWorkspaceSelection } from "@xsaas/saas-server/modules/identity/sessions/selection.ts";
import type { Workspace } from "@xsaas/saas-server/modules/workspaces/model/index.ts";
import type { TeamSummary, TeamActor, ActiveTeamMembership, TeamRoleSummary, RoleBearingMembership, TeamMemberManagementData, PendingUserInvitation, RenamedTeam } from "./model/index";

export interface CreateTeamInput {
  name: string;
  description?: string;
  avatarUrl?: string;
  analytics?: AccountWorkspaceAttribution;
}

export interface InviteUserToTeamInput {
  teamId: string;
  email: string;
  roleId: string;
  isSystemRole?: boolean;
  analytics?: AccountWorkspaceAttribution;
}

export interface InvitationAcceptance {
  success: boolean;
  teamId: string;
  teamSlug: string;
}

/** @aiPurpose Serve live authorized tenant operations. @aiUsage Construct per request; every authorized operation resolves the current identity, membership and credential audience. Mutations are never cached. */
export interface TeamService {
  createTeam(input: CreateTeamInput): Promise<TeamSummary>;
  renameTeam(input: { teamId: string; name: string }): Promise<TeamSummary>;
  getUserTeams(): Promise<TeamSummary[]>;
  getTeamForCaller(teamId: string): Promise<TeamSummary>;
  /** Trusted lookup for a guarded page; this method alone authorizes no team access. */
  getTeamBySlug(teamSlug: string): Promise<Workspace | undefined>;
  getTeamMemberManagementData(teamId: string): Promise<TeamMemberManagementData>;
  removeTeamMember(input: { teamId: string; userId: string }): Promise<{ success: true }>;
  getPendingInvitationsForCurrentUser(): Promise<PendingUserInvitation[]>;
  inviteUserToTeam(input: InviteUserToTeamInput): Promise<{ success: true }>;
  acceptTeamInvitationByToken(input: { token: string; analytics?: AccountWorkspaceAttribution }): Promise<InvitationAcceptance>;
  acceptTeamInvitationById(input: { invitationId: string; analytics?: AccountWorkspaceAttribution }): Promise<InvitationAcceptance>;
  revokeTeamInvitation(input: { teamId: string; invitationId: string }): Promise<{ success: true }>;
  listTeamRoles(teamId: string): Promise<TeamRoleSummary[]>;
}

/** @aiPurpose Expose trusted tenant administration behind an external staff guard. @aiUsage These operations do not require team membership; callers must authorize staff first. Owner and personal-tenant protections still apply. */
export interface TeamAdministration {
  applyTeamRename(input: { teamId: string; name: string; actingUserId: string | null }): Promise<RenamedTeam>;
  deleteTeamMembership(input: { teamId: string; userId: string }): Promise<{ success: true }>;
  createCustomRoleNameResolver(memberships: RoleBearingMembership[]): Promise<(membership: RoleBearingMembership) => string | null>;
}

/** @aiPurpose Select a workspace on a real cookie session after a live membership check. @aiUsage Bearer identity is insufficient; selection never authorizes subsequent team operations. */
export interface TeamSelection {
  updateSelectedTeam(input: { selectedTeam?: string }): Promise<{ success: true; selectedTeam: string | undefined }>;
}

/** @aiPurpose Group team operations and trusted attribution for transport bindings. @aiUsage Supply the attribution reader at application composition; it resolves the current verified actor only when called. */
export interface TeamOperationContext {
  teams: TeamService;
  getTeamAnalyticsAttribution(): Promise<AccountWorkspaceAttribution>;
}

export interface WorkspaceOperationContext extends TeamOperationContext {
  teamSelection: TeamSelection;
}

/** @aiPurpose Require current verified identity and live permissions, including bearer audience. @aiUsage Access adapters must preserve fail-closed membership/owner validity and resolve identities per call. */
export interface TeamAccess {
  requireVerifiedEmail(): Promise<TeamActor>;
  requireTeamPermission(input: { teamId: string; permission: string }): Promise<TeamActor>;
  getActiveTeamMembership(input: { teamId: string; userId: string }): Promise<ActiveTeamMembership | null>;
  isTeamInAudience(teamId: string): boolean;
}

export interface TeamEffects {
  updateAllSessionsOfUser(userId: string): Promise<void>;
  enqueueTeamSessionsRefresh(teamId: string): Promise<void>;
  syncStripeCustomerName(input: { stripeCustomerId: string | null; name: string }): Promise<unknown>;
  recordAccountWorkspaceFact(input: { analytics?: AccountWorkspaceAttribution; fact: AccountWorkspaceFact }): Promise<unknown>;
}

/** @aiPurpose Supply external seat policy, safe invitation delivery and address policy. @aiUsage Send the original request key/time and expiry; delivery failure follows the durable invitation write. */
export interface TeamInvitationCollaborators {
  getSeats(input: { workspaceId: string; team: Workspace }): Promise<number>;
  isEmailBlocked(email: string): Promise<boolean>;
  assertEmailNotBlocked(input: { email: string; messageKey: "Client.Dashboard.Teams.errorInvitationEmailNotAllowed" }): Promise<void>;
  getInvitationCopy(): Promise<{ locale: Locale; teamFallbackName: string; teamOwnerFallback: string }>;
  sendInvitation(input: { email: string; invitationToken: string; operation: { source: { kind: "team-invitation"; id: string }; requestKey: string; requestedAt: string }; contentExpiresAt: string; teamName: string; inviterName: string; locale: Locale }): Promise<unknown>;
}

export interface TeamServiceDependencies {
  repo: TeamRepo;
  access: TeamAccess;
  effects: TeamEffects;
  invitations: TeamInvitationCollaborators;
  sharedCreationEnabled: () => boolean;
  now: () => Date;
  randomId: () => string;
  randomHex: (bytes: number) => string;
  generateInvitationToken: () => string;
  hashInvitationToken: (token: string) => Promise<string>;
}
export interface TeamAdministrationDependencies { repo: TeamRepo; effects: TeamEffects }

export interface TeamSelectionDependencies {
  access: {
    requireCookieSession(): Promise<{ id: string; userId: string }>;
    getActiveTeamMembership: TeamAccess["getActiveTeamMembership"];
  };
  sessions: Pick<SessionWorkspaceSelection, "updateSessionSelectedTeam">;
}
