import "server-only";
import { requireVerifiedEmail } from "../identity/current-session.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertTeamAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";
import { isTeamInAudience } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { getActiveTeamMembership } from "./membership.ts";

// Bearer audience narrows live membership authority; probes return false for a foreign team,
// while the command guard throws the canonical audience refusal before membership I/O.

export const hasTeamMembership = async (teamId: string) => {
  if (!isTeamInAudience(teamId)) {
    return { hasAccess: false };
  }

  const session = await requireVerifiedEmail({ doNotThrowError: true });

  if (!session) {
    return { hasAccess: false };
  }

  const membership = await getActiveTeamMembership({ teamId, userId: session.userId });
  const isMember = !!membership;

  return {
    hasAccess: isMember,
    session: isMember ? session : undefined,
  };
};

export const hasTeamPermission = async (teamId: string, permission: string) => {
  if (!isTeamInAudience(teamId)) {
    return false;
  }

  const session = await requireVerifiedEmail();

  if (!session) {
    return false;
  }

  const membership = await getActiveTeamMembership({ teamId, userId: session.userId });

  if (!membership) {
    return false;
  }

  return membership.permissions.includes(permission);
};

export const requireTeamPermission = async (teamId: string, permission: string) => {
  assertTeamAudience(teamId);
  const session = await requireVerifiedEmail();

  if (!session) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }

  const membership = await getActiveTeamMembership({ teamId, userId: session.userId });
  const hasPermission = membership?.permissions.includes(permission);

  if (!hasPermission) {
    throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
  }

  return session;
};
