/** @aiPurpose Normalize a verified team account email and fail closed when absent. */
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Preserve the team operation policy at its native boundary. @aiUsage Use a verified actor email; absence throws before any invitation lookup. */
export function requireNormalizedTeamActorEmail(session: { user: { email: string | null | undefined } }): string {
  const email = session.user.email ? normalizeEmail(session.user.email) : null;
  if (!email) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorNoAccountEmail" });
  }
  return email;
}
