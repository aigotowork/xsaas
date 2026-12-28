/** @aiPurpose Own the parameter boundary for authoritative computed Billing reads. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingHistorySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { databaseQueryRowLimit, databaseQueryTimestamp, optionalDatabaseParameter, validDatabaseRange } from "../query-input";

export const billingBalancesInput = { id: "billing-balances", order: 20, parameters: z.strictObject({ workspaceId: idField() }) };
export const billingFulfillmentsInput = { id: "billing-fulfillments", order: 30, parameters: z.strictObject({
  workspaceId: idField(), status: optionalDatabaseParameter(billingHistorySchema.shape.status.unwrap()),
  from: optionalDatabaseParameter(databaseQueryTimestamp).meta({ control: "datetime" }),
  until: optionalDatabaseParameter(databaseQueryTimestamp).meta({ control: "datetime" }),
  limit: databaseQueryRowLimit,
}).refine(validDatabaseRange) };

export const databaseQueryInputs = [billingBalancesInput, billingFulfillmentsInput];
