/** @aiPurpose Persist subscription slots, customer claims and authoritative mirror snapshots. */
import "server-only";
import { and, eq, isNull, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { teamTable, userTable, teamTrialReservationTable as reservations } from "@xsaas/app/db/schema.ts";
import type { BillingSubscriptionRepo } from "./contracts";
export function createBillingSubscriptionRepo({ db }: { db: DrizzleD1Database }): BillingSubscriptionRepo {
  return {
    findTeam: async (input) => db.select().from(teamTable).where("teamId" in input ? eq(teamTable.id, input.teamId) : eq(teamTable.stripeCustomerId, input.customerId)).get(),
    async claimSubscription({ teamId, subscriptionId }) {
      const [claimed] = await db.update(teamTable).set({ stripeSubscriptionId: subscriptionId }).where(and(eq(teamTable.id, teamId),
        or(isNull(teamTable.stripeSubscriptionId), eq(teamTable.stripeSubscriptionId, subscriptionId)))).returning({ id: teamTable.id });
      return Boolean(claimed);
    },
    async releaseSubscription({ teamId, subscriptionId }) {
      await db.update(teamTable).set({ stripeSubscriptionId: null, subscriptionStatus: null }).where(and(eq(teamTable.id, teamId), eq(teamTable.stripeSubscriptionId, subscriptionId)));
    },
    async claimCustomer({ teamId, customerId }) {
      const [claimed] = await db.update(teamTable).set({ stripeCustomerId: customerId }).where(and(eq(teamTable.id, teamId), isNull(teamTable.stripeCustomerId))).returning({ customerId: teamTable.stripeCustomerId });
      return claimed?.customerId ?? null;
    },
    async trialFacts({ teamId, userId }) {
      const [team, user, held] = await Promise.all([
        db.select({ trialUsedAt: teamTable.trialUsedAt }).from(teamTable).where(eq(teamTable.id, teamId)).get(),
        db.select({ trialUsedAt: userTable.trialUsedAt }).from(userTable).where(eq(userTable.id, userId)).get(),
        db.select({ id: reservations.id }).from(reservations).where(or(eq(reservations.userId, userId), eq(reservations.teamId, teamId))).limit(1),
      ]);
      return { teamExists: Boolean(team), teamUsedAt: team?.trialUsedAt ?? null, userUsedAt: user?.trialUsedAt ?? null, reserved: held.length > 0 };
    },
    async markUserTrialUsed({ userId, now }) {
      await db.update(userTable).set({ trialUsedAt: now }).where(and(eq(userTable.id, userId), isNull(userTable.trialUsedAt)));
    },
    async saveProjection({ teamId, subscriptionId, projection }) {
      const [saved] = await db.update(teamTable).set(projection).where(and(eq(teamTable.id, teamId),
        or(isNull(teamTable.stripeSubscriptionId), eq(teamTable.stripeSubscriptionId, subscriptionId)))).returning({ id: teamTable.id });
      return Boolean(saved);
    },
  };
}
