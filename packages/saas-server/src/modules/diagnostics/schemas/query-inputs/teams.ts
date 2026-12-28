/** @aiPurpose Own bounded team membership inspection parameters. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { databaseQueryRowLimit } from "../query-input";

export const teamMembersInput = { id: "team-members", order: 50, parameters: z.strictObject({ teamId: idField(), limit: databaseQueryRowLimit }) };

export const databaseQueryInputs = [teamMembersInput];
