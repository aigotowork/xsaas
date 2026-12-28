/** @aiPurpose Refresh framework admin team views after native subscription cancellation completes. */
import "server-only";
import { revalidateAdminTeam } from "@xsaas/saas-vinext/utils/admin-revalidate.ts";

/** @aiPurpose Keep browser cache effects outside the native admin HTTP implementation.
 * @aiUsage Register as the admin-teams generated Action domain's onSuccess callback. */
export function completeAdminTeamAction({ input }: { input: { params: { teamId: string } } }): void {
  revalidateAdminTeam(input.params.teamId);
}
