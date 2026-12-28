/** @aiPurpose Own staff workspace values without service or storage dependencies. */
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";

export interface AdminTeamSectionList<TItem> {
  items: TItem[];
  hasMore: boolean;
}

export interface AdminTeamMemberPreview {
  userId: string;
  email: string | null;
  name: string | null;
}

export interface AdminTeamSummary {
  id: string;
  kind: WorkspaceKind;
  personalOwnerId: string | null;
  owners: AdminTeamMemberPreview[];
  name: string;
  slug: string;
  description: string | null;
  planId: string;
  subscriptionStatus: string | null;
  createdAt: Date;
  memberCount: number;
  /** At most four members; `memberCount` is the real total. */
  members: AdminTeamMemberPreview[];
}

export interface AdminTeamPage {
  teams: AdminTeamSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminTeamMember {
  membershipId: string;
  userId: string;
  email: string | null;
  name: string | null;
  roleId: string;
  /** Set only for a custom role; system roles are labelled from `roleId` at the render site. */
  roleName: string | null;
  isSystemRole: boolean;
  isActive: boolean;
  joinedAt: Date | null;
  expiresAt: Date | null;
}

export interface AdminTeamInvitation {
  id: string;
  email: string;
  roleId: string;
  /** Set only for a custom role, exactly as on a membership: the role row exists before acceptance. */
  roleName: string | null;
  isSystemRole: boolean;
  createdAt: Date;
  expiresAt: Date;
}

export interface AdminTeamApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  last4: string;
  scopes: string[];
  ownerId: string;
  ownerEmail: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
}

/**
 * What the team page paints before anything streams in: the row itself plus its billing columns.
 * Deliberately not the listing row — the detail page renders no member preview, so carrying one
 * would read every team page's memberships for nothing.
 */
export interface AdminTeamHeader {
  id: string;
  kind: WorkspaceKind;
  personalOwnerId: string | null;
  owners: AdminTeamMemberPreview[];
  name: string;
  slug: string;
  description: string | null;
  planId: string;
  subscriptionStatus: string | null;
  createdAt: Date;
  memberCount: number;
  billingEmail: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export interface AdminTeamListInput {
  page: number;
  pageSize: number;
  search?: string;
}

