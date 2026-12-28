import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const updateSelectedTeamSchema = z.object({
  selectedTeam: idField().optional(),
});

