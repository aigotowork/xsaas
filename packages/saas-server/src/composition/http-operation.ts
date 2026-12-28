/** @aiPurpose Select native request readers without acquiring invocation resources. */
import "server-only";

import type { HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { readCookieSessionFromHeaders } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationAnalytics } from "./analytics/index";
import { createApplicationAdminIdentity } from "./identity/admin-identity";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { assertOperationAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";

export function createApplicationHttpOperationDependencies(): HttpOperationDependencies {
  return {
    readCookieSession: readCookieSessionFromHeaders,
    isLiveAdmin: (input) => createApplicationAdminIdentity().isLiveAdmin(input),
    createAnalyticsAttribution: () => createApplicationAnalytics().request.readAccountWorkspaceAttribution,
    assertCapability: () => assertCmsEnabled(),
    assertAudience: assertOperationAudience,
  };
}
