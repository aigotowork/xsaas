/** @aiPurpose Keep shared identity storage contracts independent of optional producers. */
import type { SessionUser, SessionMembership, SessionCustomRole } from "@xsaas/saas-server/modules/account/model.ts";

export interface IdentityAuthorityRepo {
  findAuthority(input: { userId: string }): Promise<{ role: string; bannedAt: Date | null } | null>;
}

export interface SessionIdentityRepo {
  findUser(input: { userId: string }): Promise<SessionUser | undefined>;
  listMemberships(input: { userId: string }): Promise<SessionMembership[]>;
  listCustomRoles(input: { ids: string[] }): Promise<SessionCustomRole[]>;
}

export interface SessionLifecycleRepo {
  deleteSession(input: { sessionId: string; userId: string }): Promise<void>;
  selectTeam(input: { sessionId: string; userId: string; selectedTeam: string | undefined; now: Date }): Promise<{ selectedTeam: string | undefined } | null>;
  deleteUserSessions(input: { userId: string }): Promise<void>;
  listTeamMembers(input: { teamId: string }): Promise<{ userId: string }[]>;
}

export interface AuthRuntimeRepo {
  findUser(input: { userId: string }): Promise<SessionUser | undefined>;
  countPasskeys(input: { userId: string }): Promise<number>;
  evictOldSessions(input: { userId: string; limit: number }): Promise<void>;
}

export interface AuthMaintenanceRepo {
  purgeAuthRecords(input: { now: Date }): Promise<void>;
}

export interface UserActivityRepo {
  touch(input: { userId: string; now: Date }): Promise<void>;
}

export interface AuthProofUserRepo {
  findForReset(input: { userId: string }): Promise<{ email: string | null; bannedAt: Date | null } | undefined>;
  findForVerification(input: { email: string }): Promise<{ bannedAt: Date | null; emailVerified: boolean | null } | undefined>;
}

export interface AuthAnalyticsRepo {
  findRegistration(input: { userId: string }): Promise<{ method: string; occurredAt: number } | undefined>;
  findVerification(input: { userId: string }): Promise<{ emailVerified: boolean | null; emailVerifiedAt: Date | null } | undefined>;
}
