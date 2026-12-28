import "server-only";

import { revalidatePath } from "next/cache";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { teamListSchema, teamSchema } from "@xsaas/saas-server/modules/api/schemas/teams.schema.ts";

/** Apply framework navigation-cache completion after the native workspace command commits. */
export function completeTeamAction({ operationId, data }: { operationId: string; data: z.output<typeof teamSchema> | z.output<typeof teamListSchema> }) {
  if (operationId === "updateTeam" && !Array.isArray(data)) {
    revalidatePath("/dashboard/teams");
    revalidatePath(`/dashboard/teams/${data.slug}`);
  }
}
