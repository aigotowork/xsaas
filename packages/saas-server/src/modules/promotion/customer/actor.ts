/** @aiPurpose Resolve a live personal promotion beneficiary for cookie and account bearer callers. */
import "server-only";

import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertNotBanned } from "@xsaas/saas-server/modules/account/ban.ts";
import { isMembershipCurrentlyActive } from "@xsaas/saas-server/modules/teams/policy/index.ts";
import type { PromotionActor } from "../contracts";
import type { PromotionCustomerRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

import type { PromotionCustomerAccess } from "./ports";

export function createPromotionCustomerAccess({ repo, session: readSession, assertAudience }: {
  repo: PromotionCustomerRepo;
  session: () => Promise<{ user: { id: string } } | null>;
  assertAudience: () => void;
}): PromotionCustomerAccess {
  return { readActor: requirePromotionCustomerActor, requireActor: requirePromotionCustomerActor };

  /** @aiPurpose Recheck identity and the permanent personal owner before a mutation. @aiUsage Call without customer identity fields; selected shared workspaces never change the beneficiary. */
  async function requirePromotionCustomerActor(): Promise<PromotionActor> {
    assertAudience();
    const session = await readSession();
    if (!session) {
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
    }
    const authority = await repo.readPersonalAuthority({ userId: session.user.id });
    if (!authority) {
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
    }
    const { user, workspace } = authority;
    assertNotBanned(user);
    if (!user.emailVerified) {
      throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
    }
    const membership = workspace?.membership;
    if (!workspace || !membership || !membership.isSystemRole || membership.roleId !== SYSTEM_ROLES_ENUM.OWNER
      || !isMembershipCurrentlyActive({
        isActive: membership.isActive,
        expiresAt: membership.expiresAt,
        personalOwnerId: workspace.personalOwnerId,
      })) {
      throw new ActionError("FORBIDDEN", { key: "Client.Promotion.Customer.personalUnavailable" });
    }
    return { userId: user.id, personalWorkspaceId: workspace.id, verified: true, suspended: false, registeredAt: user.createdAt.getTime() };
  }

}
