import "server-only";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { scheduledJobTable } from "@xsaas/app/db/schema.ts";
import type { ScheduledJobRecord } from "@xsaas/saas-server/modules/scheduler/model.ts";
import type { SchedulerRepo } from "./contracts";
import { DEFAULT_SCHEDULED_JOBS_LIMIT } from "@xsaas/saas-server/modules/scheduler/policy.ts";

export function createSchedulerRepo({ db }: { db: ReturnType<typeof getDB> }): SchedulerRepo {
  return {
    deleteByDedupe: async ({ type, dedupeKey }) => {
      await db.delete(scheduledJobTable).where(and(eq(scheduledJobTable.type, type), eq(scheduledJobTable.dedupeKey, dedupeKey)));
    },
    upsert: async ({ updatedAt, ...job }) => {
      await db.insert(scheduledJobTable).values(job).onConflictDoUpdate({
        target: [scheduledJobTable.type, scheduledJobTable.dedupeKey],
        set: { payload: job.payload, runAt: job.runAt, updatedAt },
      });
    },
    listDue: ({ dispatchBefore, limit }) => db.query.scheduledJobTable.findMany({
      where: { runAt: { lte: dispatchBefore } }, orderBy: { runAt: "asc" }, limit,
    }),
    deleteDispatched: async (id) => {
      await db.delete(scheduledJobTable).where(eq(scheduledJobTable.id, id));
    },
    listScheduledJobs: async () => {
      const options = scheduledJobsQueryOptions();
      return db.select({
        id: scheduledJobTable.id, type: scheduledJobTable.type, dedupeKey: scheduledJobTable.dedupeKey,
        payload: scheduledJobTable.payload, runAt: scheduledJobTable.runAt,
        createdAt: scheduledJobTable.createdAt, updatedAt: scheduledJobTable.updatedAt,
      }).from(scheduledJobTable).where(options.where).orderBy(...options.orderBy).limit(options.limit);
    },
  };
}

/** @aiPurpose Share pending-job filtering and ordering while callers select their necessary columns. */
export function scheduledJobsQueryOptions({ type, from, until, limit = DEFAULT_SCHEDULED_JOBS_LIMIT }: {
  type?: ScheduledJobRecord["type"];
  from?: Date;
  until?: Date;
  limit?: number;
} = {}) {
  return { where: and(
    type ? eq(scheduledJobTable.type, type) : undefined,
    // A second-resolution row is inside an ISO interval only after rounding each bound up.
    from ? gte(scheduledJobTable.runAt, new Date(Math.ceil(from.getTime() / 1000) * 1000)) : undefined,
    until ? lt(scheduledJobTable.runAt, new Date(Math.ceil(until.getTime() / 1000) * 1000)) : undefined,
  ), orderBy: [asc(scheduledJobTable.runAt)], limit };
}

