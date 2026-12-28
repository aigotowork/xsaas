/** @aiPurpose Preserve role/ban invariants and isolate post-demotion credential cleanup. */
import "server-only";
import { ROLES_ENUM, type UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isBanned } from "../ban";
import type { UserAdministration, AdminUserSummary } from "./contracts";
import type { UserAdministrationRepo } from "@xsaas/saas-server/modules/account/repository/users/index.ts";
import type { UserAdministrationEffects } from "./ports";
function logDemotionCleanupFailure(step: string) {
  return (error: unknown) => {
    console.error(`Role demotion cleanup failed: ${step}`, error);
  };
}
/** @aiPurpose Bind trusted account administration. @aiUsage Browser and bearer entrypoints authorize before calling this capability. */
export function createUserAdministration({ repo, effects }: { repo: UserAdministrationRepo; effects: UserAdministrationEffects }): UserAdministration {
  return {
    listAdminUsers: (input) => repo.listAdminUsers(input),
    getAdminUserSummary,
    async getAdminUserDetail(input) {
      const user = await repo.getAdminUserDetail(input);
      if (!user) {
        throw new ActionError("NOT_FOUND", "User not found");
      }
      return user;
    },
    setUserRole,
  };
  async function getAdminUserSummary(input: { userId: string }): Promise<AdminUserSummary> {
    const user = await repo.getAdminUserSummary(input);
    if (!user) {
      throw new ActionError("NOT_FOUND", "User not found");
    }
    return user;
  }
  async function setUserRole({
    userId,
    role,
  }: {
    userId: string;
    role: UserRole;
  }): Promise<AdminUserSummary> {

    // Read before the write, or ban → promote → unban walks around `banUser`'s refusal and yields
    // an admin. Only the promotion needs it, so a demotion still costs one statement.
    if (role === ROLES_ENUM.ADMIN) {
      const target = await repo.findBanState({ userId });

      if (!target) {
        throw new ActionError("NOT_FOUND", "User not found");
      }

      if (isBanned(target)) {
        throw new ActionError(
          "PRECONDITION_FAILED",
          "This account is banned. Unban it before giving it the admin role.",
        );
      }
    }

    const updated = await repo.writeRole({ userId, role });

    if (!updated) {
      throw new ActionError("NOT_FOUND", "User not found");
    }

    if (role !== ROLES_ENUM.ADMIN) {
      // D1 has no transactions, so the role write is already durable and neither cleanup may stop
      // step 3 — the cookie session carries the old role until it is refreshed, and `requireAdmin`
      // trusts it. Each gets its own `.catch`, so one repo failing cannot skip the other.
      await Promise.all([
        effects.revokeInternalApiKeysForUser({ userId }).catch(logDemotionCleanupFailure("internal API keys")),
        effects.revokeInternalOAuthGrantsForUser({ userId }).catch(logDemotionCleanupFailure("internal OAuth grants")),
      ]);
    }

    await effects.refreshSessions({ userId });

    return getAdminUserSummary({ userId });
  }
}
