/** @aiPurpose Enforce personal audience, live administrator authority and internal scopes in order. */
import "server-only";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isBanned } from "@xsaas/saas-server/modules/account/ban.ts";
import { hasScope, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { ADMIN_SCOPE_NAMES, isAdminScope, type AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";

import type { AdminIdentity } from "./contracts";
import type { AdminIdentityDependencies } from "./ports";

const NOT_ADMIN_DETAIL = "This credential is not authorized for administrative operations.";

function missingAdminScopeDetail(scope: AdminScope): string {
  return `This credential is missing the required scope: ${scope}.`;
}

// The entry points that admit any internal scope name the whole set, because no single scope is
// the required one there.
const MISSING_ANY_ADMIN_SCOPE_DETAIL =
  `This credential is missing a required scope: one of ${ADMIN_SCOPE_NAMES.join(", ")}.`;

/** @aiPurpose Bind current authority and bearer context explicitly. @aiUsage No identity is cached; audience precedes the live role read, then scopes are checked. */
export function createAdminIdentity({ store, currentPrincipal }: AdminIdentityDependencies): AdminIdentity {
  return { isLiveAdmin, assertPrincipal: assertAdminPrincipal, assertAnyPrincipal: assertAnyAdminPrincipal };

  async function isLiveAdmin({ userId }: { userId: string }): Promise<boolean> {
    const user = await store.findAuthority({ userId });

    // The ban is read from the same row as the role, so it costs nothing extra. Banning an admin is
    // refused anyway (staff demote first), which makes this the repair for a direct database ban.
    return user?.role === ROLES_ENUM.ADMIN && !isBanned(user);
  }

  // MCP supplies the admitted principal before ambient dispatch exists; routes resolve it from the injected context.
  async function assertLiveAdminPrincipal({
    principal,
  }: {
    principal?: ApiPrincipal;
  }): Promise<ApiPrincipal> {
    const caller = principal ?? currentPrincipal();

    // Admin scopes are account-only, so no team key can hold one; asserted against the principal
    // itself because this gate must not depend on another file's catalog flag staying correct.
    if (caller.audience.type !== "personal") {
      throw new ActionError("FORBIDDEN", NOT_ADMIN_DETAIL);
    }

    // Role before scope, and both refusals are the neutral sentence unless the caller is staff.
    if (!(await isLiveAdmin({ userId: caller.userId }))) {
      throw new ActionError("FORBIDDEN", NOT_ADMIN_DETAIL);
    }

    return caller;
  }

  async function assertAdminPrincipal({
    scope,
    principal,
  }: {
    scope: AdminScope;
    /** Omit inside a request, where `apiAuth` has already established the principal. */
    principal?: ApiPrincipal;
  }): Promise<ApiPrincipal> {
    const caller = await assertLiveAdminPrincipal({ principal });

    if (!hasScope(caller, scope)) {
      throw new ActionError("FORBIDDEN", missingAdminScopeDetail(scope));
    }

    return caller;
  }

  // A write-only internal credential must be able to open its MCP session and read its document.
  async function assertAnyAdminPrincipal({
    principal,
  }: {
    /** Omit inside a request, where `apiAuth` has already established the principal. */
    principal?: ApiPrincipal;
  }): Promise<ApiPrincipal> {
    const caller = await assertLiveAdminPrincipal({ principal });

    if (!caller.scopes.some(isAdminScope)) {
      throw new ActionError("FORBIDDEN", MISSING_ANY_ADMIN_SCOPE_DETAIL);
    }

    return caller;
  }
}
