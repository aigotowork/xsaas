/** @aiPurpose Select the native cookie-session workspace mutation independently of invitations. */
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { updateSelectedTeamSchema } from "@xsaas/saas-server/modules/identity/schemas/session.schema.ts";

export const workspaceSelectionContract = {
  updateSelectedTeam: browserOperation({ operationId: "updateSelectedTeam", serverAction: "workspaces", auth: "session", input: updateSelectedTeamSchema, output: updateSelectedTeamSchema.extend({ success: z.literal(true) }) }),
};
