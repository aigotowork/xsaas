/** @aiPurpose Assemble the native service against local runtime dependencies and live access policy. */
import { createBillingAdapters } from "@xsaas/saas-server/modules/billing/access/adapters.ts";
import { createBillingService } from "@xsaas/saas-server/modules/billing/service.ts";
import { createBillingAccess } from "@xsaas/saas-server/composition/billing/access.ts";
import type { BillingAccess } from "@xsaas/saas-server/modules/billing/ports.ts";
import type { BillingAdapters } from "@xsaas/saas-server/modules/billing/access/contracts.ts";
import { isBillingEnabled } from "@xsaas/app/config/flags.ts";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { createTestBillingRuntime, type TestRuntimeInput } from "./billing-runtime";

export function createTestBillingService({ adapters = createBillingAdapters({ resources: [], capacities: [], meters: [] }), runtime = {}, access }: {
  adapters?: BillingAdapters; runtime?: TestRuntimeInput; access?: BillingAccess;
} = {}) {
  return createBillingService({ adapters, runtime: createTestBillingRuntime(runtime), access: access ?? createBillingAccess({ adapters }),
    enabled: isBillingEnabled(), returnUrl: `${SITE_URL}/dashboard/billing/history` });
}

