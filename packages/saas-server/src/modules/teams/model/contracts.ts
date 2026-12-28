/** @aiPurpose Own tenant membership, invitation and trusted rename values without persistence. */
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";

/** @aiPurpose Expose only team-list-safe fields. @aiUsage Billing and provider identifiers never belong in this projection. */
export interface TeamSummary {
  id: string;
  kind: WorkspaceKind;
  name: string;
  slug: string;
  description: string | null;
  avatarUrl: string | null;
  role: { id: string; name: string };
}

export interface TeamActor {
  userId: string;
  user: { id: string; email: string | null; firstName: string | null; lastName: string | null };
}

export interface ActiveTeamMembership {
  teamId: string;
  kind: WorkspaceKind;
  userId: string;
  roleId: string;
  isSystemRole: boolean;
  roleName: string;
  permissions: string[];
}

export interface TeamRoleSummary {
  roleId: string;
  name: string | null;
  isSystemRole: boolean;
  isAssignable: boolean;
  permissions: string[];
}

export interface RoleBearingMembership {
  teamId: string;
  roleId: string;
  isSystemRole: boolean;
}

export interface TeamMember {
  id: string;
  userId: string;
  roleId: string;
  roleName: string | null;
  isSystemRole: boolean;
  isActive: boolean;
  joinedAt: Date | null;
  user: { id: string; email: string | null; firstName: string | null; lastName: string | null; avatar: string | null };
}

export interface PendingTeamInvitation {
  id: string;
  email: string;
  roleId: string;
  roleName: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  expiresAt: Date;
}

export interface TeamMemberManagementData {
  canRevokeInvitations: boolean;
  members: TeamMember[];
  pendingInvitations: PendingTeamInvitation[];
}

export interface PendingUserInvitation {
  id: string;
  teamId: string;
  team: { id: string; name: string; slug: string; avatarUrl: string | null };
  roleId: string;
  isSystemRole: boolean;
  createdAt: Date;
  expiresAt: Date | null;
  invitedBy: { id: string; firstName: string | null; lastName: string | null; email: string | null; avatar: string | null };
}

export interface RenamedTeam {
  id: string;
  personalOwnerId: string | null;
  name: string;
  slug: string;
  description: string | null;
  avatarUrl: string | null;
  stripeCustomerId: string | null;
}
