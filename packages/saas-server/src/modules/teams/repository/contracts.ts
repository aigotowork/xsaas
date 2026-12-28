/** @aiPurpose Define unique semantic tenant persistence and atomic graph guarantees. */
import type { AdminTeamMemberPreview, AdminTeamApiKey } from "@xsaas/saas-server/modules/administration/teams/model/index.ts";
import type { Workspace } from "@xsaas/saas-server/modules/workspaces/model/index.ts";
import type { RenamedTeam, TeamMember, PendingUserInvitation } from "@xsaas/saas-server/modules/teams/model/index.ts";
import type { TrialAttempt, TrialAttemptParams, TrialReservation, TrialReservationOwner } from "@xsaas/saas-server/modules/teams/trials/model/index.ts";

export interface StoredRole { id: string; teamId: string; name: string; permissions: string[] }
export interface StoredMembership {
  id: string; teamId: string; userId: string; roleId: string; isSystemRole: number; isActive: number; expiresAt: Date | null;
}
export interface ListedMembership extends StoredMembership {
  team: Pick<Workspace, "id" | "personalOwnerId" | "name" | "slug" | "description" | "avatarUrl">;
}
export interface StoredInvitation {
  id: string; teamId: string; email: string; roleId: string; isSystemRole: number; invitedBy: string;
  createdAt: Date; expiresAt: Date | null; acceptedAt: Date | null;
  team: { slug: string; personalOwnerId: string | null };
}

export interface InvitationWrite {
  id: string; teamId: string; email: string; roleId: string; isSystemRole: boolean; tokenHash: string;
  invitedBy: string; expiresAt: Date; now: Date;
}
export interface MembershipAcceptanceWrite {
  invitation: StoredInvitation; userId: string; roleId: string; isSystemRole: boolean; now: Date; maxJoined: number;
}

/** @aiPurpose Keep each capacity-checked tenant graph write indivisible. @aiUsage Known uniqueness collisions return collision; ambiguous storage errors must propagate and never become absence/capacity. */
export interface TeamRepo {
  getTeamBySlug(slug: string): Promise<Workspace | undefined>;
  getTeam(teamId: string): Promise<Workspace | undefined>;
  getUserTeamCounts(input: { userId: string; now: Date }): Promise<{ teamsOwned: number; teamsJoined: number }>;
  createSharedTeamAtomically(input: { teamId: string; membershipId: string; userId: string; name: string; slug: string; description: string | null; avatarUrl: string | null; now: Date; maxOwned: number; maxJoined: number }): Promise<"created" | "capacity" | "collision">;
  renameTeam(input: { teamId: string; name: string }): Promise<RenamedTeam | undefined>;
  listUserMemberships(userId: string): Promise<ListedMembership[]>;
  listRoles(teamId: string): Promise<StoredRole[]>;
  findRolesByIds(ids: string[]): Promise<StoredRole[]>;
  findRole(input: { teamId: string; roleId: string }): Promise<StoredRole | undefined>;
  listMembers(teamId: string): Promise<Omit<TeamMember, "roleName">[]>;
  listPendingTeamInvitations(input: { teamId: string; now: Date }): Promise<{ id: string; email: string; roleId: string; isSystemRole: number; createdAt: Date; expiresAt: Date }[]>;
  listPendingUserInvitations(input: { email: string; now: Date }): Promise<PendingUserInvitation[]>;
  findMembership(input: { teamId: string; userId: string }): Promise<(StoredMembership & { team: { personalOwnerId: string | null } }) | undefined>;
  deleteMembership(input: { teamId: string; userId: string }): Promise<void>;
  findInvitation(input: { tokenHash: string } | { invitationId: string; email: string }): Promise<StoredInvitation | undefined>;
  findPendingInvitation(input: { teamId: string; email: string }): Promise<{ id: string; expiresAt: Date | null } | undefined>;
  replacePendingInvitation(input: InvitationWrite): Promise<void>;
  deleteInvitation(id: string): Promise<void>;
  insertInvitationWithinSeatCap(input: { invitation: InvitationWrite; seats: number }): Promise<"created" | "capacity" | "collision">;
  markInvitationAccepted(input: { invitationId: string; userId: string; now: Date }): Promise<void>;
  acceptInvitationAtomically(input: MembershipAcceptanceWrite & { membershipId: string }): Promise<"accepted" | "capacity" | "collision">;
  reactivateMembershipAtomically(input: MembershipAcceptanceWrite): Promise<boolean>;
  revokePendingInvitation(input: { teamId: string; invitationId: string }): Promise<boolean>;
}

export interface AdminTeamListRecord {
  id: string;
  personalOwnerId: string | null;
  name: string;
  slug: string;
  description: string | null;
  subscriptionPlanId: Workspace["subscriptionPlanId"];
  subscriptionStatus: string | null;
  createdAt: Date;
  memberCount: number;
  members: AdminTeamMemberPreview[];
  owners: AdminTeamMemberPreview[];
}
export interface AdminTeamHeaderRecord extends Omit<AdminTeamListRecord, "members"> {
  billingEmail: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}
export interface AdminTeamMembershipRecord {
  teamId: string;
  personalOwnerId: string | null;
  membershipId: string;
  userId: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  roleId: string;
  isSystemRole: number;
  isActive: number;
  joinedAt: Date | null;
  expiresAt: Date | null;
}
export interface AdminTeamInvitationRecord {
  teamId: string;
  id: string;
  email: string;
  roleId: string;
  isSystemRole: number;
  createdAt: Date;
  expiresAt: Date;
}
export interface AdminTeamRepo {
  listTeams(input: { offset: number; limit: number; search?: string }): Promise<{ items: AdminTeamListRecord[]; totalCount: number }>;
  getTeamHeader(input: { teamId: string }): Promise<AdminTeamHeaderRecord | undefined>;
  listTeamMembers(input: { teamId: string; limit: number }): Promise<AdminTeamMembershipRecord[]>;
  listTeamInvitations(input: { teamId: string; now: Date; limit: number }): Promise<AdminTeamInvitationRecord[]>;
  listTeamApiKeys(input: { teamId: string; now: Date; limit: number }): Promise<AdminTeamApiKey[]>;
}

export interface TrialReservationRepo {
  acquireTrialAttempt(input: TrialAttemptParams): Promise<TrialAttempt | null>;
  releaseTrialReservation(input: TrialReservationOwner): Promise<void>;
  recordReservationSubscription(input: TrialReservationOwner & { stripeSubscriptionId: string }): Promise<void>;
  recordOrphanedSubscription(input: TrialReservationOwner & { orphanedSubscriptionId: string }): Promise<void>;
  markReservationRecoveryAttempt(input: { id: string; lastError?: string; now?: Date }): Promise<void>;
  findStaleTrialReservations(input: { createdBefore: Date; recoveredBefore: Date; limit: number }): Promise<TrialReservation[]>;
  getRecordedSubscription(teamId: string): Promise<string | null>;
}

