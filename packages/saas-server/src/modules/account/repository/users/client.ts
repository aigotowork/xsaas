/** @aiPurpose Read safe staff account projections and write the authoritative account role. */
import "server-only";
import { and, eq, isNotNull, like, sql } from "drizzle-orm";
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/app/db/schema.ts";
import type { AdminUserSummary, AdminUserPage, AdminUserDetail } from "@xsaas/saas-server/modules/account/administration/model.ts";
import type { UserAdministrationRepo } from "./contracts";
const ADMIN_USER_COLUMNS = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  emailVerified: true,
  name: true,
  createdAt: true,
  lastActiveAt: true,
  bannedAt: true,
} as const;

interface AdminUserRow {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  emailVerified: boolean | null;
  name: string | null;
  createdAt: Date;
  lastActiveAt: Date | null;
  bannedAt: Date | null;
}

function toSummary(user: AdminUserRow): AdminUserSummary {
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? (user.firstName && user.lastName ? `${user.firstName} ${user.lastName}` : null),
    role: user.role,
    status: user.emailVerified ? "active" : "inactive",
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
    bannedAt: user.bannedAt,
  };
}

/** Adds the columns only the one-user page shows to the listing projection. */
const ADMIN_USER_DETAIL_COLUMNS = {
  ...ADMIN_USER_COLUMNS,
  avatar: true,
  updatedAt: true,
  signUpIpAddress: true,
  emailVerifiedAt: true,
} as const;

const ADMIN_PASSKEY_COLUMNS = {
  id: true,
  aaguid: true,
  counter: true,
  name: true,
  deviceType: true,
  backedUp: true,
  createdAt: true,
} as const;

/** @aiPurpose Bind account administration persistence. @aiUsage Use behind an authorized administration capability. */
export function createUserAdministrationRepo({ db }: { db: ReturnType<typeof getDB> }): UserAdministrationRepo {
  async function listAdminUsers({
    page,
    pageSize,
    emailFilter,
    bannedOnly,
  }: {
    page: number;
    pageSize: number;
    emailFilter?: string;
    /** Narrows to suspended accounts, which is how staff work through an abuse wave. */
    bannedOnly?: boolean;
  }): Promise<AdminUserPage> {
    const offset = (page - 1) * pageSize;

    // The count and the page must filter identically, so each condition is written once and both
    // sides express it — one as a drizzle operator, one as a relational filter.
    const emailPattern = emailFilter ? `%${emailFilter}%` : null;

    const countConditions = [
      emailPattern ? like(userTable.email, emailPattern) : undefined,
      bannedOnly ? isNotNull(userTable.bannedAt) : undefined,
    ].filter((condition) => condition !== undefined);

    const [[{ count }], users] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)` })
        .from(userTable)
        .where(countConditions.length > 0 ? and(...countConditions) : undefined),
      db.query.userTable.findMany({
        columns: ADMIN_USER_COLUMNS,
        // An empty filter object and no filter at all are not the same request to drizzle, so an
        // unfiltered listing passes `undefined` rather than `{}`.
        where: countConditions.length > 0
          ? {
              ...(emailPattern ? { email: { like: emailPattern } } : {}),
              ...(bannedOnly ? { bannedAt: { isNotNull: true } } : {}),
            }
          : undefined,
        orderBy: { createdAt: "desc" },
        limit: pageSize,
        offset,
      }),
    ]);

    return {
      users: users.map(toSummary),
      totalCount: count,
      page,
      pageSize,
      totalPages: Math.ceil(count / pageSize),
    };
  }

  async function getAdminUserSummary({ userId }: { userId: string }): Promise<AdminUserSummary | undefined> {
    const user = await db.query.userTable.findFirst({
      where: { id: userId },
      columns: ADMIN_USER_COLUMNS,
    });

    if (!user) {
      return undefined;
    }

    return toSummary(user);
  }

  async function getAdminUserDetail({ userId }: { userId: string }): Promise<AdminUserDetail | undefined> {

    const [user, passkeys] = await Promise.all([
      db.query.userTable.findFirst({ where: { id: userId }, columns: ADMIN_USER_DETAIL_COLUMNS }),
      db.query.passKeyCredentialTable.findMany({
        where: { userId },
        columns: ADMIN_PASSKEY_COLUMNS,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    if (!user) {
      return undefined;
    }

    return { ...user, passkeys };
  }

  return {
    listAdminUsers, getAdminUserSummary, getAdminUserDetail,
    findBanState: ({ userId }) => db.query.userTable.findFirst({ where: { id: userId }, columns: { bannedAt: true } }),
    async writeRole({ userId, role }) {
      const updated = await db.update(userTable).set({ role }).where(eq(userTable.id, userId)).returning({ id: userTable.id });
      return updated.length > 0;
    },
  };
}
