/** @aiPurpose Own the framework team detail and listing refresh scope after committed admin writes. */
import "server-only";

import { revalidatePath } from "next/cache";
import { ADMIN_TEAMS_PATH } from "@xsaas/app/config/constants.ts";

/** Refresh the detail and the list that carries team member counts and preview faces. */
export function revalidateAdminTeam(teamId: string): void {
  revalidatePath(`${ADMIN_TEAMS_PATH}/${teamId}`);
  revalidatePath(ADMIN_TEAMS_PATH);
}
