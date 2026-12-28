/** @aiPurpose Select Billing adapters per request/task, without retaining a principal or D1 session globally. */
import "server-only";
import { createBillingService, type BillingService, type BillingMaintenance, type CommerceRuntime, createBillingTeamReader, type BillingTeamReader } from "@xsaas/saas-server/modules/billing/index.ts";
import { recoverPaidPurchases } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { BillingScenarioReader } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { listFulfillments, ensureDueGrants } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";

import { createBillingAccess } from "./access";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { getTeamSubscription } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { createBillingInvocation, requireApplicationBilling } from "./application";
import type { BillingInvocation } from "./contracts";

/** Staff and customer share the selected registration, session and instant. */
export function createApplicationBillingScope(input: Partial<BillingInvocation> = {}) {
  const selection = requireApplicationBilling();
  const scope = createBillingInvocation(input);
  return { adapters: selection.createAdapters(scope), runtime: selection.createRuntime(scope) };
}

export function createApplicationBillingRuntime(input: Partial<BillingInvocation> & { database?: D1Database } = {}): CommerceRuntime {
  return requireApplicationBilling().createRuntime(createBillingInvocation(input));
}

export function createApplicationBillingService(): BillingService {
  const selection = requireApplicationBilling();
  const { adapters, runtime } = createApplicationBillingScope();
  return createBillingService({
    adapters, runtime, access: createBillingAccess({ adapters }),
    enabled: selection.isEnabled(), returnUrl: selection.returnUrl,
  });
}

/** Preserve the scheduler's original instant across both ordered maintenance phases. */
export function createApplicationBillingMaintenance({ now }: { now: Date }): BillingMaintenance {
  const runtime = createApplicationBillingRuntime({ now: now.getTime() });
  return {
    recoverPayments: () => recoverPaidPurchases({ runtime }),
    ensureDueGrants: () => ensureDueGrants({ runtime }),
  };
}

export function createApplicationBillingTeamReader(): BillingTeamReader {
  return createBillingTeamReader({
    authorize: ({ teamId }) => requireTeamPermission(teamId, TEAM_PERMISSIONS.ACCESS_BILLING),
    readSubscription: ({ teamId }) => getTeamSubscription(teamId),
  });
}

export function createApplicationBillingScenarioReader(): BillingScenarioReader {
  const runtime = createApplicationBillingRuntime();
  const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now });
  return { getBalanceSummary: ledger.getBalanceSummary, listFulfillments: (input) => listFulfillments({ ...input, runtime }) };
}
