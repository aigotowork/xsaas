/** @aiPurpose Read administrator authority from the supplied request database session. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { IdentityAuthorityRepo } from "./contracts";

/** @aiPurpose Adapt one request database to live authority reads. @aiUsage Supply the original session; never retain it globally. */
export function createIdentityAuthorityRepo({ database }: { database: ReturnType<typeof getDB> }): IdentityAuthorityRepo {
  return {
    async findAuthority({ userId }) {
      return await database.query.userTable.findFirst({ where: { id: userId }, columns: { role: true, bannedAt: true } }) ?? null;
    },
  };
}
