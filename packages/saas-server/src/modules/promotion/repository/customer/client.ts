/** @aiPurpose Read live personal Promotion authority without trusting session or selected-team claims. */
import "server-only";
import { and, eq } from "drizzle-orm";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import type { PromotionCustomerRepo } from "./contracts";

export function createD1PromotionCustomerRepo({ db }: { db: ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> }): PromotionCustomerRepo {
  return {
    async readPersonalAuthority({ userId }) {
      const [row] = await db.select({
        userId: userTable.id, emailVerified: userTable.emailVerified, bannedAt: userTable.bannedAt, createdAt: userTable.createdAt,
        workspaceId: teamTable.id, personalOwnerId: teamTable.personalOwnerId,
        isSystemRole: teamMembershipTable.isSystemRole, roleId: teamMembershipTable.roleId,
        isActive: teamMembershipTable.isActive, expiresAt: teamMembershipTable.expiresAt,
      }).from(userTable).leftJoin(teamTable, eq(teamTable.personalOwnerId, userTable.id))
        .leftJoin(teamMembershipTable, and(eq(teamMembershipTable.teamId, teamTable.id), eq(teamMembershipTable.userId, userTable.id)))
        .where(eq(userTable.id, userId)).limit(1);
      if (!row) {
        return null;
      }
      return {
        user: { id: row.userId, emailVerified: Boolean(row.emailVerified), bannedAt: row.bannedAt, createdAt: row.createdAt },
        workspace: row.workspaceId ? { id: row.workspaceId, personalOwnerId: row.personalOwnerId,
          membership: row.roleId ? { isSystemRole: Boolean(row.isSystemRole), roleId: row.roleId,
            isActive: Boolean(row.isActive), expiresAt: row.expiresAt } : null } : null,
      };
    },
  };
}
