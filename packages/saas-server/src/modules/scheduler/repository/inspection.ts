/** @aiPurpose Discover the scheduler's diagnostic projection with its authoritative query options. */
import "server-only";
import { scheduledJobTable } from "@xsaas/app/db/schema.ts";
import { scheduledJobsInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/scheduler.ts";
import { DATABASE_SCENARIO_DEFAULT_ROWS } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import { defineStoredDatabaseQuery, repositoryProjection } from "@xsaas/saas-server/runtime/storage/index.ts";
import { scheduledJobsQueryOptions } from "./client";

export const databaseQueries = [defineStoredDatabaseQuery({
  input: scheduledJobsInput, preview: {}, limit: (parameters) => parameters.limit ?? DATABASE_SCENARIO_DEFAULT_ROWS,
  build({ database, parameters, fetchLimit }) {
    const options = scheduledJobsQueryOptions({ type: parameters.type, from: parameters.from === undefined ? undefined : new Date(parameters.from),
      until: parameters.until === undefined ? undefined : new Date(parameters.until), limit: fetchLimit });
    const columns = { id: scheduledJobTable.id, type: scheduledJobTable.type, dedupeKey: scheduledJobTable.dedupeKey,
      runAt: scheduledJobTable.runAt, createdAt: scheduledJobTable.createdAt, updatedAt: scheduledJobTable.updatedAt };
    return { columns, query: database.select(repositoryProjection(columns)).from(scheduledJobTable).where(options.where).orderBy(...options.orderBy).limit(options.limit) };
  },
  roles: { scheduled_job: { id: "scheduled-job", role: "pending-job" } },
})];
