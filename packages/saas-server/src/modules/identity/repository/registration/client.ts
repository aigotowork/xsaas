/** @aiPurpose Match registration blocklist patterns in one indexed D1 query. */
import "server-only";
import { and, eq, inArray, or } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { bannedEmailTable } from "@xsaas/app/db/schema.ts";
import { BLOCKED_EMAIL_KINDS, buildEmailMatchCandidates } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import type { AuthProofUserRepo } from "../contracts";
import type { RegistrationRepo } from "./contracts";
/** @aiPurpose Bind the uncached blocklist read. @aiUsage Borrow the primary request session. */
export function createRegistrationRepo({ db }: { db: ReturnType<typeof getDB> }): RegistrationRepo {
  return { isEmailBlocked };
  async function isEmailBlocked({ email }: { email: string }): Promise<boolean> {
    const candidates = buildEmailMatchCandidates(email);

    // Not an address at all. The caller's own email validation refuses it; this guard has no
    // opinion, and returning "blocked" here would refuse a malformed input for the wrong reason.
    if (!candidates) {
      return false;
    }

    const match = await db
      .select({ id: bannedEmailTable.id })
      .from(bannedEmailTable)
      .where(or(
        and(
          eq(bannedEmailTable.kind, BLOCKED_EMAIL_KINDS.EMAIL),
          eq(bannedEmailTable.value, candidates.address),
        ),
        and(
          eq(bannedEmailTable.kind, BLOCKED_EMAIL_KINDS.DOMAIN),
          eq(bannedEmailTable.value, candidates.domain),
        ),
        and(
          eq(bannedEmailTable.kind, BLOCKED_EMAIL_KINDS.DOMAIN_SUFFIX),
          inArray(bannedEmailTable.value, candidates.domainSuffixes),
        ),
      ))
      .limit(1);

    return match.length > 0;
  }

}

/** Borrow the same request D1 session as the native proof authority. */
export function createAuthProofUserRepo({ db }: { db: ReturnType<typeof getDB> }): AuthProofUserRepo {
  return {
    findForReset: ({ userId }) => db.query.userTable.findFirst({ where: { id: userId }, columns: { email: true, bannedAt: true } }),
    findForVerification: ({ email }) => db.query.userTable.findFirst({ where: { email }, columns: { bannedAt: true, emailVerified: true } }),
  };
}
