/** @aiPurpose Own the pending-job inspection parameters once. */
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { databaseQueryRowLimit, databaseQueryTimestamp, optionalDatabaseParameter, validDatabaseRange } from "../query-input";

export const scheduledJobsInput = { id: "scheduled-jobs", order: 10, parameters: z.strictObject({
  type: optionalDatabaseParameter(z.enum(Object.values(SCHEDULED_JOB_TYPES))),
  from: optionalDatabaseParameter(databaseQueryTimestamp).meta({ control: "datetime" }),
  until: optionalDatabaseParameter(databaseQueryTimestamp).meta({ control: "datetime" }),
  limit: databaseQueryRowLimit,
}).refine(validDatabaseRange) };

export const databaseQueryInputs = [scheduledJobsInput];
