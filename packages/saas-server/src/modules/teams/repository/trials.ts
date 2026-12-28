/** @aiPurpose Persist stable team-trial attempts and bounded recovery bookkeeping with an injected D1 session. */
import "server-only";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamTrialReservationTable } from "@xsaas/app/db/schema.ts";
import { isUniqueConstraintError } from "./writes/index";
import { matchesTrialAttempt, type TrialAttempt, type TrialAttemptParams, type TrialReservation, type TrialReservationOwner } from "@xsaas/saas-server/modules/teams/trials/model/index.ts";
import type { TrialReservationRepo } from "./contracts";

/** @aiPurpose Bind trial attempts to primary D1 and a trusted clock. @aiUsage Unknown writes retain the exact reservation and propagate. */
export function createTrialReservationRepo({ db, now: clock }: { db: ReturnType<typeof getDB>; now: () => Date }): TrialReservationRepo {
  return {
    acquireTrialAttempt,
    releaseTrialReservation,
    recordReservationSubscription,
    recordOrphanedSubscription,
    markReservationRecoveryAttempt,
    findStaleTrialReservations,
    async getRecordedSubscription(teamId) {
      const team = await db.query.teamTable.findFirst({ where: { id: teamId }, columns: { stripeSubscriptionId: true } });
      return team?.stripeSubscriptionId ?? null;
    },
  };

  async function findTrialAttempt({ teamId, userId }: TrialReservationOwner) {
    const [attempt] = await db.select().from(teamTrialReservationTable)
      .where(or(eq(teamTrialReservationTable.userId, userId), eq(teamTrialReservationTable.teamId, teamId))).limit(1);
    return attempt;
  }

  async function acquireTrialAttempt(params: TrialAttemptParams): Promise<TrialAttempt | null> {
    const [existingAttempt, team, user] = await Promise.all([
      findTrialAttempt(params),
      db.query.teamTable.findFirst({ where: { id: params.teamId } }),
      db.query.userTable.findFirst({ where: { id: params.userId } }),
    ]);
    if (!team || !user || team.trialUsedAt || user.trialUsedAt) {
      return null;
    }
    if (existingAttempt) {
      return matchesTrialAttempt({ attempt: existingAttempt, params }) ? { ...existingAttempt, isResume: true } : null;
    }
    try {
      const [reservation] = await db.insert(teamTrialReservationTable)
        .values({ ...params, createdAt: clock(), updatedAt: clock() }).returning({ id: teamTrialReservationTable.id });
      return reservation ? { ...params, id: reservation.id, isResume: false } : null;
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
      const winningAttempt = await findTrialAttempt(params);
      if (!winningAttempt || !matchesTrialAttempt({ attempt: winningAttempt, params })) {
        return null;
      }
      return { ...winningAttempt, isResume: true };
    }
  }

  async function releaseTrialReservation({ teamId, userId }: TrialReservationOwner): Promise<void> {
    await db.delete(teamTrialReservationTable)
      .where(and(eq(teamTrialReservationTable.userId, userId), eq(teamTrialReservationTable.teamId, teamId)));
  }

  async function recordReservationSubscription({ teamId, userId, stripeSubscriptionId }: TrialReservationOwner & { stripeSubscriptionId: string }): Promise<void> {
    await db.update(teamTrialReservationTable).set({ stripeSubscriptionId })
      .where(and(eq(teamTrialReservationTable.userId, userId), eq(teamTrialReservationTable.teamId, teamId)));
  }

  async function recordOrphanedSubscription({ teamId, userId, orphanedSubscriptionId }: TrialReservationOwner & { orphanedSubscriptionId: string }): Promise<void> {
    await db.update(teamTrialReservationTable).set({ orphanedSubscriptionId })
      .where(and(eq(teamTrialReservationTable.userId, userId), eq(teamTrialReservationTable.teamId, teamId)));
  }

  async function markReservationRecoveryAttempt({ id, lastError, now = clock() }: { id: string; lastError?: string; now?: Date }): Promise<void> {
    await db.update(teamTrialReservationTable).set({ lastRecoveryAt: now, ...(lastError ? { lastError } : {}) })
      .where(eq(teamTrialReservationTable.id, id));
  }

  async function findStaleTrialReservations({ createdBefore, recoveredBefore, limit }: {
    createdBefore: Date;
    recoveredBefore: Date;
    limit: number;
  }): Promise<TrialReservation[]> {
    return db.select().from(teamTrialReservationTable).where(and(
      lt(teamTrialReservationTable.createdAt, createdBefore),
      or(isNull(teamTrialReservationTable.lastRecoveryAt), lt(teamTrialReservationTable.lastRecoveryAt, recoveredBefore)),
    )).limit(limit);
  }
}
