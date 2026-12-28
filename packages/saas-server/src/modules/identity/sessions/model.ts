/** @aiPurpose Declare native session identity without following repositories or service factories. */
import type { SessionMembership, SessionUser } from "@xsaas/saas-server/modules/account/model.ts";
import type { WorkspaceKind } from "@xsaas/saas-server/modules/workspaces/model/index.ts";

/** The current active workspace projection, after native membership and ownership policy. */
export interface SessionTeam {
  id: string;
  kind: WorkspaceKind;
  name: string;
  slug: string;
  role: { id: string; name: string; isSystemRole: boolean };
  permissions: string[];
  planId: SessionMembership["team"]["subscriptionPlanId"];
  subscriptionStatus: SessionMembership["team"]["subscriptionStatus"];
}

export interface AppSession {
  id: string;
  userId: string;
  expiresAt: number;
  createdAt: number;
  user: SessionUser & { initials?: string };
  country?: string;
  city?: string;
  continent?: string;
  ip?: string | null;
  userAgent?: string | null;
  authenticationType?: string;
  teams?: SessionTeam[];
  selectedTeam?: string;
}
