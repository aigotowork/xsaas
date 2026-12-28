/** @aiPurpose Bind Billing authority to live application authentication and team policy. */
import "server-only";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getBearerPrincipal, requireScope } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { assertTeamAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";
import { requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { getActiveTeamMembership } from "@xsaas/saas-server/composition/teams/membership.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { AuthorizedBillingTarget, BillingAccessIntent, BillingAdapters } from "@xsaas/saas-server/modules/billing/access/contracts.ts";
import type { BillingAccess } from "@xsaas/saas-server/modules/billing/ports.ts";
import { assertBillingResourceTarget } from "@xsaas/saas-server/modules/billing/access/authorize.ts";

export function createBillingAccess({ adapters }: { adapters: BillingAdapters }): BillingAccess {
  return { authorize, isBearer: () => Boolean(getBearerPrincipal()) };

  /** @aiPurpose Derive actor identity and narrow live permissions for a billing target. @aiUsage Read/purchase serve cookie and scoped bearer callers; use is trusted server execution only. */
  async function authorize({ target, intent }: {
    target: BillingTarget;
    intent: BillingAccessIntent;
  }): Promise<AuthorizedBillingTarget> {
    assertTeamAudience(target.workspaceId);
    if (getBearerPrincipal()) {
      if (intent === "use") {
        throw new ActionError("FORBIDDEN", { key: "Client.BillingPlatform.errorTrustedUsageOnly" });
      }
      requireScope(intent === "purchase" ? "billing:write" : "billing:read");
    }
    const session = intent === "use"
      ? await requireVerifiedEmail()
      : await requireTeamPermission(target.workspaceId, TEAM_PERMISSIONS.ACCESS_BILLING);
    if (intent === "use" && !await getActiveTeamMembership({ teamId: target.workspaceId, userId: session.userId })) {
      throw new ActionError("FORBIDDEN", { key: "Client.Dashboard.Teams.errorTeamPermissionRequired" });
    }
    return {
      target: await assertBillingResourceTarget({ target, adapters }),
      actor: { kind: "user", id: session.userId },
    };
  }

}
