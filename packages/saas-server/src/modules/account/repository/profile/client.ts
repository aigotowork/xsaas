/** @aiPurpose Persist safe account profiles in one primary-consistent D1 batch. */
import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/app/db/schema.ts";
import { authSessionTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import type { AccountProfileRepo, AccountSessionRepo } from "./contracts";
const UPDATED_USER_COLUMNS = {
  id: userTable.id,
  email: userTable.email,
  firstName: userTable.firstName,
  lastName: userTable.lastName,
  role: userTable.role,
  emailVerified: userTable.emailVerified,
  emailVerifiedAt: userTable.emailVerifiedAt,
  avatar: userTable.avatar,
  preferredLocale: userTable.preferredLocale,
  createdAt: userTable.createdAt,
  updatedAt: userTable.updatedAt,
  bannedAt: userTable.bannedAt,
};

/** @aiPurpose Adapt D1 profile persistence. @aiUsage Borrow the request's database session. */
export function createAccountProfileRepo({ db }: { db: ReturnType<typeof getDB> }): AccountProfileRepo {
  return { writeUserProfile, async setUserLocale({ userId, locale }) {
    await db.update(userTable).set({ preferredLocale: locale }).where(eq(userTable.id, userId));
  } };
  async function writeUserProfile({ userId, input }: { userId: string; input: UserSettingsSchema }) {

    // One batch, so the read sees the row just before this write, at no extra round trip.
    const [[previousUser], [updatedUser]] = await db.batch([
      db.select(UPDATED_USER_COLUMNS).from(userTable).where(eq(userTable.id, userId)),
      db.update(userTable)
        .set({
          ...input,
          name: `${input.firstName} ${input.lastName}`.trim(),
        })
        .where(eq(userTable.id, userId))
        .returning(UPDATED_USER_COLUMNS),
    ]);

    return { previousUser, updatedUser };

  }

}

/** Read only live native D1 sessions; revocation remains owner scoped. */
export function createAccountSessionRepo({ db }: { db: ReturnType<typeof getDB> }): AccountSessionRepo {
  return {
    listLive({ userId, now }) {
      return db.select({
        id: authSessionTable.id, userId: authSessionTable.userId,
        createdAt: authSessionTable.createdAt, expiresAt: authSessionTable.expiresAt,
        userAgent: authSessionTable.userAgent, ipAddress: authSessionTable.ipAddress,
        selectedTeam: authSessionTable.selectedTeam,
      }).from(authSessionTable).where(and(eq(authSessionTable.userId, userId), gt(authSessionTable.expiresAt, now)))
        .orderBy(desc(authSessionTable.createdAt));
    },
    async delete({ sessionId, userId }) {
      await db.delete(authSessionTable).where(and(eq(authSessionTable.id, sessionId), eq(authSessionTable.userId, userId)));
    },
  };
}
