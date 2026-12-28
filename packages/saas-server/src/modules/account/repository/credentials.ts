/** @aiPurpose Read one staff credential overview without duplicating OAuth store scans. */
import "server-only";
import { sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { customerApiKeyScopes, isLiveApiKey } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import type { AdminApiKeySummary, CredentialMembership } from "@xsaas/saas-server/modules/account/administration/model.ts";
import type { UserCredentialRepo } from "./contracts";
/** @aiPurpose Bind staff credential metadata reads. @aiUsage Share a request session; callers resolve team roles. */
export function createUserCredentialRepo({ db, now }: {
  db: ReturnType<typeof getDB>; now: () => Date;
}): UserCredentialRepo {
  return { listUserApiKeys: ({ userId }) => listUserApiKeys(userId), listUserTeamMemberships: ({ userId }) => listUserTeamMemberships(userId) };
  async function listUserApiKeys(userId: string): Promise<AdminApiKeySummary[]> {
    const rows = await db.query.apiKeyTable.findMany({
      where: { userId, RAW: (table) => sql`(${isLiveApiKey({ now: now(), table })} and ${customerApiKeyScopes(table.scopes)})` },
      columns: {
        id: true,
        name: true,
        keyPrefix: true,
        last4: true,
        scopes: true,
        teamId: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
      with: { team: { columns: { name: true } } },
      orderBy: { createdAt: "desc" },
    });

    return rows.map(({ team, ...key }) => ({ ...key, teamName: team?.name ?? null }));
  }

  async function listUserTeamMemberships(userId: string): Promise<CredentialMembership[]> {

    const memberships = await db.query.teamMembershipTable.findMany({
      where: { userId },
      columns: {
        id: true,
        teamId: true,
        roleId: true,
        isSystemRole: true,
        isActive: true,
        joinedAt: true,
        expiresAt: true,
      },
      with: { team: { columns: { name: true, slug: true, personalOwnerId: true } } },
    });

    return memberships.map((membership) => ({
      ...membership, isSystemRole: Boolean(membership.isSystemRole),
    }));
  }

}
