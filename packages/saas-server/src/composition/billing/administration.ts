/** @aiPurpose Supply one request-scoped set of explicit staff Billing dependencies. */
import "server-only";
import { createBillingAdministration, type BillingAdministration } from "@xsaas/saas-server/modules/administration/billing/index.ts";
import { cache } from "react";
import { requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createBillingAdminAccess } from "@xsaas/saas-server/modules/billing/adapters/admin-access.ts";
import type { AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/ports.ts";
import { createApplicationAdminIdentity } from "../identity/admin-identity";
import { createApplicationAdminTeamReader } from "../teams/administration";
import { createApplicationBillingScope } from "./index";
import { requireApplicationBilling } from "./application";

export const createApplicationAdminBillingDependencies = cache(function createApplicationAdminBillingDependencies(): AdminBillingDependencies {
  const teams = createApplicationAdminTeamReader();
  return {
    ...createApplicationBillingScope(),
    content: requireApplicationBilling().getCatalogContentRegistry(),
    ...createBillingAdminAccess({ requireSession: requireAdmin, identity: createApplicationAdminIdentity() }),
    getWorkspace: async ({ workspaceId }) => {
      const header = await teams.getAdminTeamHeader({ teamId: workspaceId });
      return { id: header.id, name: header.name, slug: header.slug };
    },
  };
});

/** @aiPurpose Share one staff Billing dependency graph across native Action capabilities.
 * @aiUsage Create after admission for each invocation; do not cache this context. */
export function createBillingAdminActionContext(): {
  billingDependencies: AdminBillingDependencies;
  billingAdministration: BillingAdministration;
} {
  const billingDependencies = createApplicationAdminBillingDependencies();
  return {
    billingDependencies,
    billingAdministration: createBillingAdministration({ dependencies: billingDependencies }),
  };
}
