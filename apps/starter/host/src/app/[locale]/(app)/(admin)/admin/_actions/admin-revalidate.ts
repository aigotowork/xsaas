import "server-only";

import { revalidatePath } from "next/cache";

import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { revalidateAdminTeam } from "@xsaas/saas-vinext/utils/admin-revalidate.ts";

// Which admin pages a write invalidates, in one place rather than one rule per action file. The
// team and user surfaces overlap — a membership and a team-scoped API key each render on both, and
// either page can act on one — so the rule has to be the same whichever door the write came through.
//
// These pages are dynamic behind `requireAdmin`, so a full reload is always fresh; what goes stale
// without this is the acting admin's client router cache.

function revalidateAdminUser(userId: string): void {
  revalidatePath(`${ADMIN_USERS_PATH}/${userId}`);
}

/** A membership or a team-scoped API key: both pages list it, either page can act on it. */
function revalidateAdminTeamAndUser({
  teamId,
  userId,
}: {
  teamId: string | null;
  userId: string;
}): void {
  if (teamId) {
    revalidateAdminTeam(teamId);
  }

  revalidateAdminUser(userId);
}

/** Cache invalidation must not turn a committed revoke into an unknown mutation result. */
export function revalidateAdminApiKey(input: { teamId: string | null; userId: string }): void {
  try {
    revalidateAdminTeamAndUser(input);
  } catch {
    console.error("Admin API key source context refresh failed");
  }
  try {
    revalidatePath("/admin/api-keys");
  } catch {
    console.error("Admin API key workbench refresh failed");
  }
}
