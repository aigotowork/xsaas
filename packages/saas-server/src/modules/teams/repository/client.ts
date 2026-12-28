/** @aiPurpose Implement semantic tenant reads and indivisible capacity writes with an injected D1 session. */
import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamInvitationTable, teamMembershipTable, teamTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getActiveMembershipSql } from "./membership";
import type { TeamRepo } from "./contracts";
import { bothGuards, buildInvitationAcceptance, buildInvitationInsert, buildMembershipInsert, buildMembershipReactivation, buildTeamInsert, isUniqueConstraintError, whenTeamExists, withinJoinedTeamCap, withinOwnedTeamCap, withinSeatCap } from "./writes/index";
import { didInsert, toUnixSeconds } from "@xsaas/saas-cloudflare/database/d1-write.ts";
import { createPendingTeamInvitationsQuery, createPendingUserInvitationsQuery } from "./invitations-query";

/** @aiPurpose Preserve native D1 atomic write boundaries behind a replaceable tenant repository. @aiUsage Supply the request/task database; never capture it in an isolate-global instance. */
export function createTeamRepo({ db }: { db: ReturnType<typeof getDB> }): TeamRepo {
  const d1 = db.$client;
  return {
    getTeamBySlug: (slug) => db.query.teamTable.findFirst({ where: { slug } }),
    getTeam: (teamId) => db.query.teamTable.findFirst({ where: { id: teamId } }),
    async getUserTeamCounts({ userId, now }) {
      const common = and(eq(teamMembershipTable.userId, userId), isNull(teamTable.personalOwnerId), getActiveMembershipSql({ now }));
      const [owned, joined] = await Promise.all([
        db.select({ value: count() }).from(teamMembershipTable).innerJoin(teamTable, eq(teamMembershipTable.teamId, teamTable.id))
          .where(and(common, eq(teamMembershipTable.roleId, SYSTEM_ROLES_ENUM.OWNER), eq(teamMembershipTable.isSystemRole, 1))),
        db.select({ value: count() }).from(teamMembershipTable).innerJoin(teamTable, eq(teamMembershipTable.teamId, teamTable.id)).where(common),
      ]);
      return { teamsOwned: owned[0]?.value ?? 0, teamsJoined: joined[0]?.value ?? 0 };
    },
    async createSharedTeamAtomically(input) {
      const { teamId, membershipId, userId, name, slug, description, avatarUrl, now, maxOwned, maxJoined } = input;
      const nowSec = toUnixSeconds(now);
      try {
        const results = await d1.batch([
          buildTeamInsert(d1, { id: teamId, name, slug, description, avatarUrl, nowSec }, bothGuards(
            withinOwnedTeamCap({ userId, max: maxOwned, nowSec }), withinJoinedTeamCap({ userId, max: maxJoined, nowSec }),
          )),
          buildMembershipInsert(d1, { id: membershipId, teamId, userId, roleId: SYSTEM_ROLES_ENUM.OWNER,
            isSystemRole: true, invitedBy: userId, invitedAtSec: nowSec, joinedAtSec: nowSec, nowSec }, whenTeamExists(teamId)),
        ]);
        return didInsert(results[0]) ? "created" : "capacity";
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return "collision";
        }
        throw error;
      }
    },
    async renameTeam({ teamId, name }) {
      const [team] = await db.update(teamTable).set({ name }).where(eq(teamTable.id, teamId)).returning({
        id: teamTable.id, personalOwnerId: teamTable.personalOwnerId, name: teamTable.name, slug: teamTable.slug,
        description: teamTable.description, avatarUrl: teamTable.avatarUrl, stripeCustomerId: teamTable.stripeCustomerId,
      });
      return team;
    },
    listUserMemberships: (userId) => db.query.teamMembershipTable.findMany({
      where: { userId },
      columns: { id: true, teamId: true, userId: true, roleId: true, isSystemRole: true, isActive: true, expiresAt: true },
      with: { team: { columns: { id: true, personalOwnerId: true, name: true, slug: true, description: true, avatarUrl: true } } },
    }),
    listRoles: (teamId) => db.query.teamRoleTable.findMany({ where: { teamId } }),
    findRolesByIds: (ids) => db.query.teamRoleTable.findMany({ where: { id: { in: ids } }, columns: { id: true, name: true, teamId: true, permissions: true } }),
    findRole: ({ teamId, roleId }) => db.query.teamRoleTable.findFirst({ where: { id: roleId, teamId } }),
    async listMembers(teamId) {
      const rows = await db.query.teamMembershipTable.findMany({
        where: { teamId }, with: { user: { columns: { id: true, firstName: true, lastName: true, email: true, avatar: true } } },
      });
      return rows.map((member) => ({ id: member.id, userId: member.userId, roleId: member.roleId,
        isSystemRole: Boolean(member.isSystemRole), isActive: Boolean(member.isActive), joinedAt: member.joinedAt, user: member.user }));
    },
    listPendingTeamInvitations: ({ teamId, now }) => createPendingTeamInvitationsQuery({ database: db, teamId, now }),
    async listPendingUserInvitations({ email, now }) {
      const rows = await createPendingUserInvitationsQuery({ database: db, email, now });
      return rows.map((invitation) => ({ id: invitation.id, teamId: invitation.teamId, team: invitation.team,
        roleId: invitation.roleId, isSystemRole: Boolean(invitation.isSystemRole), createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt, invitedBy: invitation.invitedByUser }));
    },
    findMembership: ({ teamId, userId }) => db.query.teamMembershipTable.findFirst({ where: { teamId, userId }, with: { team: { columns: { personalOwnerId: true } } } }),
    async deleteMembership({ teamId, userId }) {
      await db.delete(teamMembershipTable).where(and(eq(teamMembershipTable.teamId, teamId), eq(teamMembershipTable.userId, userId)));
    },
    findInvitation(input) {
      return db.query.teamInvitationTable.findFirst({
        where: "tokenHash" in input ? { token: input.tokenHash } : { id: input.invitationId, email: input.email },
        with: { team: { columns: { slug: true, personalOwnerId: true } } },
      });
    },
    findPendingInvitation: ({ teamId, email }) => db.query.teamInvitationTable.findFirst({ where: { teamId, email, acceptedAt: { isNull: true } } }),
    async replacePendingInvitation(input) {
      await db.update(teamInvitationTable).set({ roleId: input.roleId, isSystemRole: input.isSystemRole ? 1 : 0,
        token: input.tokenHash, expiresAt: input.expiresAt, invitedBy: input.invitedBy, updatedAt: input.now }).where(eq(teamInvitationTable.id, input.id));
    },
    async deleteInvitation(id) {
      await db.delete(teamInvitationTable).where(eq(teamInvitationTable.id, id));
    },
    async insertInvitationWithinSeatCap({ invitation, seats }) {
      const nowSec = toUnixSeconds(invitation.now);
      try {
        const result = await buildInvitationInsert(d1, { ...invitation, expiresAtSec: toUnixSeconds(invitation.expiresAt), nowSec },
          withinSeatCap({ teamId: invitation.teamId, seats, nowSec })).run();
        return didInsert(result) ? "created" : "capacity";
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return "collision";
        }
        throw error;
      }
    },
    async markInvitationAccepted({ invitationId, userId, now }) {
      await db.update(teamInvitationTable).set({ acceptedAt: now, acceptedBy: userId, updatedAt: now })
        .where(and(eq(teamInvitationTable.id, invitationId), isNull(teamInvitationTable.acceptedAt)));
    },
    async acceptInvitationAtomically({ invitation, membershipId, userId, roleId, isSystemRole, now, maxJoined }) {
      const nowSec = toUnixSeconds(now);
      try {
        const result = await d1.batch([
          buildMembershipInsert(d1, { id: membershipId, teamId: invitation.teamId, userId, roleId, isSystemRole,
            invitedBy: invitation.invitedBy, invitedAtSec: toUnixSeconds(invitation.createdAt), joinedAtSec: nowSec, nowSec },
          withinJoinedTeamCap({ userId, max: maxJoined, nowSec })),
          buildInvitationAcceptance(d1, { invitationId: invitation.id, teamId: invitation.teamId, userId, nowSec }),
        ]);
        return didInsert(result[0]) ? "accepted" : "capacity";
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          return "collision";
        }
        throw error;
      }
    },
    async reactivateMembershipAtomically({ invitation, userId, roleId, isSystemRole, now, maxJoined }) {
      const nowSec = toUnixSeconds(now);
      const result = await d1.batch([
        buildMembershipReactivation(d1, { teamId: invitation.teamId, userId, roleId, isSystemRole, invitationId: invitation.id, nowSec },
          withinJoinedTeamCap({ userId, max: maxJoined, nowSec })),
        buildInvitationAcceptance(d1, { invitationId: invitation.id, teamId: invitation.teamId, userId, nowSec }),
      ]);
      return didInsert(result[0]);
    },
    async revokePendingInvitation({ teamId, invitationId }) {
      const rows = await db.delete(teamInvitationTable).where(and(eq(teamInvitationTable.id, invitationId),
        eq(teamInvitationTable.teamId, teamId), isNull(teamInvitationTable.acceptedAt))).returning({ id: teamInvitationTable.id });
      return rows.length > 0;
    },
  };
}
