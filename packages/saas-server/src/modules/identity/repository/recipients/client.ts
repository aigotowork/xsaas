/** @aiPurpose Read current verified-recipient facts without owning email delivery policy. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { IdentityEmailRepo } from "./contracts";

/** @aiPurpose Bind verified-address lookups. @aiUsage Borrow the caller's primary database session. */
export function createIdentityEmailRepo({ db }: { db: ReturnType<typeof getDB> }): IdentityEmailRepo {
  return {
    async verifiedRecipient({ userId }) {
      const user = await db.query.userTable.findFirst({ where: { id: userId }, columns: { email: true, emailVerified: true } });
      return user?.emailVerified ? user.email : null;
    },
    async matchVerifiedAddress({ address }) {
      const users = await db.query.userTable.findMany({ where: { email: address, emailVerified: true }, columns: { id: true }, limit: 2 });
      return users.length === 1 ? users[0].id : null;
    },
  };
}
