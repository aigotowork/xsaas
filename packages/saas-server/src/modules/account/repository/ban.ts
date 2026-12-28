/** @aiPurpose Persist account ban transitions, bounded history and cleanup selections. */
import "server-only";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable, userBanEventTable, teamInvitationTable } from "@xsaas/app/db/schema.ts";
import { USER_BAN_EVENT_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import type { UserBanEvent } from "@xsaas/saas-server/modules/account/administration/model.ts";
import type { AccountBanRepo } from "./contracts";
/** @aiPurpose Bind ban persistence to the current primary session. @aiUsage Do not expose this trusted store to unguarded transports. */
export function createAccountBanRepo({ db }: { db: ReturnType<typeof getDB> }): AccountBanRepo {
  return {
    readOwnedAndMemberTeams: ({ userId }) => readOwnedAndMemberTeams(userId),
    listUserBanEvents,
    findUser: ({ userId }) => db.query.userTable.findFirst({ where: { id: userId }, columns: { id: true, email: true, firstName: true, role: true, bannedAt: true } }),
    listApiKeyIds: ({ userId }) => db.query.apiKeyTable.findMany({ where: { userId }, columns: { id: true } }),
    listPendingInvitations: ({ userId }) => db.query.teamInvitationTable.findMany({ where: { invitedBy: userId, acceptedAt: { isNull: true } }, columns: { id: true } }),
    revokeSentInvitations: ({ userId }) => revokeSentInvitations(userId),
    async readSubscriptionId({ teamId }) {
      const team = await db.query.teamTable.findFirst({ where: { id: teamId }, columns: { stripeSubscriptionId: true } });
      return team?.stripeSubscriptionId ?? null;
    },
    async finalizeEvent({ eventId, facts }) {
      await db.update(userBanEventTable).set(facts).where(eq(userBanEventTable.id, eventId));
    },
    async readBanStamp({ userId }) {
      const row = await db.query.userTable.findFirst({ where: { id: userId }, columns: { bannedAt: true } });
      return row?.bannedAt ?? null;
    },
    async flipBan({ userId, bannedAt }) {
      const [row] = await db.update(userTable).set({ bannedAt }).where(and(eq(userTable.id, userId), isNull(userTable.bannedAt))).returning({ id: userTable.id });
      return Boolean(row);
    },
    async liftBan({ userId }) {
      const [row] = await db.update(userTable).set({ bannedAt: null }).where(and(eq(userTable.id, userId), isNotNull(userTable.bannedAt))).returning({ id: userTable.id });
      return Boolean(row);
    },
    async appendEvent(input) {
      const [event] = await db.insert(userBanEventTable).values(input).returning({ id: userBanEventTable.id, createdAt: userBanEventTable.createdAt });
      return event;
    },
    async readLatestCancellationCount({ userId }) {
      const [event] = await db.query.userBanEventTable.findMany({ where: { userId, action: "ban" }, columns: { cancelledSubscriptionCount: true }, orderBy: { createdAt: "desc" }, limit: 1 });
      return event?.cancelledSubscriptionCount ?? 0;
    },
  };
  function isOwnerMembership(membership: { roleId: string; isSystemRole: number }): boolean {
    return Boolean(membership.isSystemRole) && membership.roleId === SYSTEM_ROLES_ENUM.OWNER;
  }

  async function readOwnedAndMemberTeams(userId: string) {
    const memberships = await db.query.teamMembershipTable.findMany({
      where: { userId },
      columns: { teamId: true, roleId: true, isSystemRole: true },
      with: { team: { columns: { name: true, slug: true } } },
    });

    return {
      ownedTeamIds: memberships.filter(isOwnerMembership).map((membership) => membership.teamId),
      memberOnlyTeams: memberships
        .filter((membership) => !isOwnerMembership(membership))
        .map((membership) => ({
          teamId: membership.teamId,
          teamName: membership.team.name,
          teamSlug: membership.team.slug,
        })),
    };
  }

  function toActorName({
    firstName,
    lastName,
    email,
  }: {
    firstName: string | null;
    lastName: string | null;
    email: string | null;
  }): string | null {
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    return fullName || email || null;
  }

  /**
   * Actor ids -> display names, resolved at read time rather than stored: the event keeps the id
   * as a record, and the name follows whatever the admin's profile says today.
   */
  async function resolveActorNames(actorUserIds: string[]): Promise<Map<string, string | null>> {
    // At most USER_BAN_EVENT_PAGE_SIZE distinct ids, well inside SQLite's bound-parameter ceiling.
    const ids = [...new Set(actorUserIds)];
    if (ids.length === 0) {
      return new Map();
    }

    const actors = await db.query.userTable.findMany({
      where: { id: { in: ids } },
      columns: { id: true, firstName: true, lastName: true, email: true },
    });

    return new Map(actors.map((actor) => [actor.id, toActorName(actor)]));
  }

  /**
   * One user's ban history, newest first and always bounded. For a repeat offender this list is the
   * thing staff actually need, and it is why the events are stored rather than the state alone.
   */
  async function listUserBanEvents({
    userId,
    limit = USER_BAN_EVENT_PAGE_SIZE,
  }: {
    userId: string;
    limit?: number;
  }): Promise<UserBanEvent[]> {
    const events = await db.query.userBanEventTable.findMany({
      where: { userId },
      columns: {
        id: true,
        action: true,
        internalReason: true,
        externalReason: true,
        actorUserId: true,
        noticeQueuedAt: true,
        cancelledSubscriptionCount: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      limit: Math.min(limit, USER_BAN_EVENT_PAGE_SIZE),
    });

    const actorNames = await resolveActorNames(
      events.flatMap((event) => (event.actorUserId ? [event.actorUserId] : [])),
    );

    return events.map((event) => ({
      ...event,
      actorName: event.actorUserId ? (actorNames.get(event.actorUserId) ?? null) : null,
    }));
  }

  async function revokeSentInvitations(userId: string): Promise<number> {
    const revoked = await db
      .delete(teamInvitationTable)
      .where(and(
        eq(teamInvitationTable.invitedBy, userId),
        isNull(teamInvitationTable.acceptedAt),
      ))
      .returning({ id: teamInvitationTable.id });

    return revoked.length;
  }

}
