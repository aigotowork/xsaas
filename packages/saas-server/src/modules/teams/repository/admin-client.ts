/** @aiPurpose Query bounded staff workspace projections with an injected D1 session. */
import "server-only";
import { and, count, desc, eq, exists, gte, inArray, isNull, like, lte, or, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, teamInvitationTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { customerApiKeyScopes, isLiveApiKey } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";

import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";
import { toDisplayName, type AdminTeamMemberPreview } from "@xsaas/saas-server/modules/administration/teams/model/index.ts";
import type { AdminTeamRepo, AdminTeamListRecord, AdminTeamHeaderRecord } from "./contracts";

const TEAM_MEMBER_PREVIEW_LIMIT = 4;
const TEAM_ID_CHUNK_SIZE = 50;

export function createAdminTeamRepo({ db }: { db: ReturnType<typeof getDB> }): AdminTeamRepo {
  return { listTeams, getTeamHeader, listTeamMembers, listTeamInvitations, listTeamApiKeys };

  async function listTeams({ offset, limit, search }: { offset: number; limit: number; search?: string }): Promise<{ items: AdminTeamListRecord[]; totalCount: number }> {
    const filter = buildTeamSearchFilter(search);
    const [[{ totalCount }], teams] = await Promise.all([
      db.select({ totalCount: count() }).from(teamTable).where(filter),
      db.select({
        id: teamTable.id, personalOwnerId: teamTable.personalOwnerId, name: teamTable.name, slug: teamTable.slug,
        description: teamTable.description, subscriptionPlanId: teamTable.subscriptionPlanId,
        subscriptionStatus: teamTable.subscriptionStatus, createdAt: teamTable.createdAt,
      }).from(teamTable).where(filter).orderBy(desc(teamTable.createdAt)).limit(limit).offset(offset),
    ]);
    const teamIds = teams.map(({ id }) => id);
    const [memberCounts, members, owners] = await Promise.all([
      countMembers(teamIds), listMemberPreviews(teamIds), listTeamOwners(teamIds),
    ]);
    return { totalCount, items: teams.map((team) => ({ ...team,
      memberCount: memberCounts.get(team.id) ?? 0,
      members: members.get(team.id) ?? [],
      owners: owners.get(team.id) ?? [],
    })) };
  }

  async function getTeamHeader({ teamId }: { teamId: string }): Promise<AdminTeamHeaderRecord | undefined> {
    const team = await db.query.teamTable.findFirst({ where: { id: teamId }, columns: {
      id: true, personalOwnerId: true, name: true, slug: true, description: true, subscriptionPlanId: true,
      subscriptionStatus: true, createdAt: true, billingEmail: true, stripeCustomerId: true, stripeSubscriptionId: true,
    } });
    if (!team) {
      return undefined;
    }
    const [memberCount, owners] = await Promise.all([countTeamMembers(teamId), listTeamOwners([teamId])]);
    return { ...team, memberCount, owners: owners.get(teamId) ?? [] };
  }

  function listTeamMembers({ teamId, limit }: { teamId: string; limit: number }) {
    return db.select({
      teamId: teamTable.id, personalOwnerId: teamTable.personalOwnerId, membershipId: teamMembershipTable.id,
      userId: userTable.id, email: userTable.email, firstName: userTable.firstName, lastName: userTable.lastName,
      roleId: teamMembershipTable.roleId, isSystemRole: teamMembershipTable.isSystemRole,
      isActive: teamMembershipTable.isActive, joinedAt: teamMembershipTable.joinedAt, expiresAt: teamMembershipTable.expiresAt,
    }).from(teamMembershipTable).innerJoin(userTable, eq(userTable.id, teamMembershipTable.userId))
      .innerJoin(teamTable, eq(teamTable.id, teamMembershipTable.teamId)).where(eq(teamMembershipTable.teamId, teamId))
      .orderBy(teamMembershipTable.joinedAt).limit(limit);
  }

  function listTeamInvitations({ teamId, now, limit }: { teamId: string; now: Date; limit: number }) {
    return db.select({ teamId: teamInvitationTable.teamId, id: teamInvitationTable.id, email: teamInvitationTable.email,
      roleId: teamInvitationTable.roleId, isSystemRole: teamInvitationTable.isSystemRole,
      createdAt: teamInvitationTable.createdAt, expiresAt: teamInvitationTable.expiresAt,
    }).from(teamInvitationTable).where(and(eq(teamInvitationTable.teamId, teamId),
      isNull(teamInvitationTable.acceptedAt), gte(teamInvitationTable.expiresAt, now)))
      .orderBy(teamInvitationTable.expiresAt).limit(limit);
  }

  function listTeamApiKeys({ teamId, now, limit }: { teamId: string; now: Date; limit: number }) {
    return db.select({ id: apiKeyTable.id, name: apiKeyTable.name, keyPrefix: apiKeyTable.keyPrefix,
      last4: apiKeyTable.last4, scopes: apiKeyTable.scopes, ownerId: userTable.id, ownerEmail: userTable.email,
      createdAt: apiKeyTable.createdAt, lastUsedAt: apiKeyTable.lastUsedAt, expiresAt: apiKeyTable.expiresAt,
    }).from(apiKeyTable).innerJoin(userTable, eq(userTable.id, apiKeyTable.userId))
      .where(and(eq(apiKeyTable.teamId, teamId), isLiveApiKey({ now }), customerApiKeyScopes(apiKeyTable.scopes)))
      .orderBy(apiKeyTable.createdAt).limit(limit);
  }

  function buildTeamSearchFilter(search: string | undefined) {
    const pattern = search ? `%${search}%` : null;
    if (!pattern) {
      return undefined;
    }
    const memberMatches = db.select({ matched: sql`1` }).from(teamMembershipTable)
      .innerJoin(userTable, eq(userTable.id, teamMembershipTable.userId))
      .where(and(eq(teamMembershipTable.teamId, teamTable.id), like(userTable.email, pattern)));
    return or(like(teamTable.name, pattern), like(teamTable.slug, pattern), exists(memberMatches));
  }

  async function listMemberPreviews(teamIds: string[]): Promise<Map<string, AdminTeamMemberPreview[]>> {
    const previews = new Map<string, AdminTeamMemberPreview[]>();
    for (const batch of chunk({ items: teamIds, size: TEAM_ID_CHUNK_SIZE })) {
      const ranked = db.select({ teamId: teamMembershipTable.teamId, userId: userTable.id, email: userTable.email,
        firstName: userTable.firstName, lastName: userTable.lastName,
        rank: sql<number>`row_number() over (partition by ${teamMembershipTable.teamId}
          order by ${teamMembershipTable.joinedAt} asc, ${userTable.id} asc)`.as("rank"),
      }).from(teamMembershipTable).innerJoin(userTable, eq(userTable.id, teamMembershipTable.userId))
        .where(inArray(teamMembershipTable.teamId, batch)).as("ranked");
      const rows = await db.select({ teamId: ranked.teamId, userId: ranked.userId, email: ranked.email,
        firstName: ranked.firstName, lastName: ranked.lastName,
      }).from(ranked).where(lte(ranked.rank, TEAM_MEMBER_PREVIEW_LIMIT));
      for (const row of rows) {
        const items = previews.get(row.teamId) ?? [];
        items.push({ userId: row.userId, email: row.email, name: toDisplayName(row) });
        previews.set(row.teamId, items);
      }
    }
    return previews;
  }

  async function countMembers(teamIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const batch of chunk({ items: teamIds, size: TEAM_ID_CHUNK_SIZE })) {
      const rows = await db.select({ teamId: teamMembershipTable.teamId, memberCount: count() })
        .from(teamMembershipTable).where(inArray(teamMembershipTable.teamId, batch)).groupBy(teamMembershipTable.teamId);
      for (const row of rows) {
        counts.set(row.teamId, row.memberCount);
      }
    }
    return counts;
  }

  async function listTeamOwners(teamIds: string[]): Promise<Map<string, AdminTeamMemberPreview[]>> {
    const owners = new Map<string, AdminTeamMemberPreview[]>();
    for (const batch of chunk({ items: teamIds, size: TEAM_ID_CHUNK_SIZE })) {
      const rows = await db.select({ teamId: teamTable.id, userId: userTable.id, email: userTable.email,
        firstName: userTable.firstName, lastName: userTable.lastName,
      }).from(teamTable).leftJoin(teamMembershipTable, and(eq(teamMembershipTable.teamId, teamTable.id),
        isNull(teamTable.personalOwnerId), eq(teamMembershipTable.roleId, SYSTEM_ROLES_ENUM.OWNER), eq(teamMembershipTable.isSystemRole, 1)))
        .innerJoin(userTable, eq(userTable.id, sql`coalesce(${teamTable.personalOwnerId}, ${teamMembershipTable.userId})`))
        .where(inArray(teamTable.id, batch)).orderBy(userTable.id);
      for (const row of rows) {
        const items = owners.get(row.teamId) ?? [];
        items.push({ userId: row.userId, email: row.email, name: toDisplayName(row) });
        owners.set(row.teamId, items);
      }
    }
    return owners;
  }

  async function countTeamMembers(teamId: string): Promise<number> {
    const [row] = await db.select({ memberCount: count() }).from(teamMembershipTable)
      .where(eq(teamMembershipTable.teamId, teamId));
    return row?.memberCount ?? 0;
  }
}
