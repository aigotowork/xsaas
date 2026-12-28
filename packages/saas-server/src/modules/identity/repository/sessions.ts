/** @aiPurpose Read safe current identity facts and persist owner-scoped live session changes. */
import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { authSessionTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { SessionIdentityRepo, SessionLifecycleRepo, AuthRuntimeRepo, UserActivityRepo } from "./contracts";

const USER_COLUMNS = {
  id: true, email: true, firstName: true, lastName: true, role: true,
  emailVerified: true, emailVerifiedAt: true, avatar: true, preferredLocale: true,
  createdAt: true, updatedAt: true, bannedAt: true,
} as const;

export function createSessionIdentityRepo({ db }: { db: ReturnType<typeof getDB> }): SessionIdentityRepo {
  return {
    findUser: ({ userId }) => db.query.userTable.findFirst({ where: { id: userId }, columns: USER_COLUMNS }),
    listMemberships: ({ userId }) => db.query.teamMembershipTable.findMany({
      where: { userId }, columns: { teamId: true, roleId: true, isSystemRole: true, isActive: true, expiresAt: true },
      with: { team: { columns: { personalOwnerId: true, name: true, slug: true, subscriptionPlanId: true, subscriptionStatus: true } } },
    }),
    listCustomRoles: ({ ids }) => ids.length === 0 ? Promise.resolve([]) : db.query.teamRoleTable.findMany({
      where: { id: { in: ids } }, columns: { id: true, teamId: true, name: true, permissions: true },
    }),
  };
}

export function createSessionLifecycleRepo({ db }: { db: ReturnType<typeof getDB> }): SessionLifecycleRepo {
  return {
    async deleteSession({ sessionId, userId }) {
      await db.delete(authSessionTable).where(and(eq(authSessionTable.id, sessionId), eq(authSessionTable.userId, userId)));
    },
    async selectTeam({ sessionId, userId, selectedTeam, now }) {
      const [session] = await db.update(authSessionTable).set({ selectedTeam: selectedTeam ?? null })
        .where(and(eq(authSessionTable.id, sessionId), eq(authSessionTable.userId, userId), gt(authSessionTable.expiresAt, now)))
        .returning({ selectedTeam: authSessionTable.selectedTeam });
      return session ? { selectedTeam: session.selectedTeam ?? undefined } : null;
    },
    async deleteUserSessions({ userId }) {
      await db.delete(authSessionTable).where(eq(authSessionTable.userId, userId));
    },
    listTeamMembers: ({ teamId }) => db.query.teamMembershipTable.findMany({ where: { teamId }, columns: { userId: true } }),
  };
}

export function createAuthRuntimeRepo({ db }: { db: ReturnType<typeof getDB> }): AuthRuntimeRepo {
  const identity = createSessionIdentityRepo({ db });
  return {
    findUser: identity.findUser,
    countPasskeys: ({ userId }) => db.$count(passKeyCredentialTable, eq(passKeyCredentialTable.userId, userId)),
    async evictOldSessions({ userId, limit }) {
      await db.run(sql`DELETE FROM ${authSessionTable} WHERE ${authSessionTable.userId} = ${userId}
        AND ${authSessionTable.id} NOT IN (SELECT id FROM ${authSessionTable} WHERE ${authSessionTable.userId} = ${userId}
        ORDER BY rowid DESC LIMIT ${limit})`);
    },
  };
}

export function createUserActivityRepo({ db }: { db: ReturnType<typeof getDB> }): UserActivityRepo {
  return { async touch({ userId, now }) {
    await db.update(userTable).set({ lastActiveAt: now }).where(eq(userTable.id, userId));
  } };
}
