/** @aiPurpose Own the feature-history inspection parameter boundary. */
import { FEATURE_KEYS } from "@xsaas/app/config/features/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { optionalDatabaseParameter } from "../query-input";

export const featureChangesInput = { id: "feature-changes", order: 40, parameters: z.strictObject({ key: optionalDatabaseParameter(z.enum(FEATURE_KEYS)) }) };

export const databaseQueryInputs = [featureChangesInput];
