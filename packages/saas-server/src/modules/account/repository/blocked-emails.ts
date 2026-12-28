/** @aiPurpose Persist blocklist entries and count matches without mutating existing accounts. */
import "server-only";
import { eq, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { bannedEmailTable, userTable } from "@xsaas/app/db/schema.ts";
import { BLOCKED_EMAIL_KINDS, type ParsedEmailPattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import type { AdminBlockedEmailPage } from "@xsaas/saas-server/modules/account/administration/model.ts";
import type { BlockedEmailRepo } from "./contracts";
const BLOCKED_EMAIL_COLUMNS = {
  id: true,
  kind: true,
  value: true,
  pattern: true,
  reason: true,
  createdByUserId: true,
  createdAt: true,
} as const;

/** The same projection as columns above, in the shape `.returning()` takes. */
const BLOCKED_EMAIL_RETURNING = {
  id: bannedEmailTable.id,
  kind: bannedEmailTable.kind,
  value: bannedEmailTable.value,
  pattern: bannedEmailTable.pattern,
  reason: bannedEmailTable.reason,
  createdByUserId: bannedEmailTable.createdByUserId,
  createdAt: bannedEmailTable.createdAt,
};

function matchingUsersCondition(parsed: ParsedEmailPattern) {
  const email = sql`lower(${userTable.email})`;

  if (parsed.kind === BLOCKED_EMAIL_KINDS.EMAIL) {
    return sql`${email} = ${parsed.value}`;
  }

  // Domain labels are `[a-z0-9-]` and `.`, so a parsed value can carry no `%` or `_`: these
  // patterns are literal despite being `LIKE`.
  const atDomain = `%@${parsed.value}`;

  if (parsed.kind === BLOCKED_EMAIL_KINDS.DOMAIN) {
    return sql`${email} LIKE ${atDomain}`;
  }

  return sql`(${email} LIKE ${atDomain} OR ${email} LIKE ${`%@%.${parsed.value}`})`;
}

/** @aiPurpose Bind uncached blocklist persistence. @aiUsage Only authorized staff may write. */
export function createBlockedEmailRepo({ db }: { db: ReturnType<typeof getDB> }): BlockedEmailRepo {
  return {
    listBlockedEmails,
    findPattern: ({ kind, value }) => db.query.bannedEmailTable.findFirst({ where: { kind, value }, columns: BLOCKED_EMAIL_COLUMNS }),
    async insert(input) {
      const [created] = await db.insert(bannedEmailTable).values(input).returning(BLOCKED_EMAIL_RETURNING);
      return created;
    },
    async delete({ id }) {
      const deleted = await db.delete(bannedEmailTable).where(eq(bannedEmailTable.id, id)).returning({ id: bannedEmailTable.id });
      return deleted.length > 0;
    },
    async countMatching(parsed) {
      const [row] = await db.select({ count: sql<number>`count(*)` }).from(userTable).where(matchingUsersCondition(parsed));
      return row?.count ?? 0;
    },
  };
  async function listBlockedEmails({
    page,
    pageSize,
  }: {
    page: number;
    pageSize: number;
  }): Promise<AdminBlockedEmailPage> {

    const [[{ count }], entries] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(bannedEmailTable),
      db.query.bannedEmailTable.findMany({
        columns: BLOCKED_EMAIL_COLUMNS,
        orderBy: { createdAt: "desc" },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ]);

    return {
      entries,
      totalCount: count,
      page,
      pageSize,
      totalPages: Math.ceil(count / pageSize),
    };
  }

}
