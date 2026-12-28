/** @aiPurpose Bind the native staff finance readers to one admitted cookie invocation's dependencies. */
import "server-only";
import { readAdminBillingCatalog } from "@xsaas/saas-server/modules/administration/billing/catalog.ts";
import { readAssetWorkspaces, readCurrentAssets, readConsoleOperations, readConsoleOperation, readConsoleAssetGrants } from "@xsaas/saas-server/modules/administration/billing/console/assets.ts";
import { readCatalogCollection, readCatalogDetail, readCatalogBindings } from "@xsaas/saas-server/modules/administration/billing/console/catalog.ts";
import { readConsolePurchases, readConsolePurchase, readConsolePaymentFacts, readConsoleFulfillments, readConsoleFulfillment, readConsoleAttempts, readConsoleSubscriptions } from "@xsaas/saas-server/modules/administration/billing/console/commerce.ts";
import { readAdminBillingWorkbench, readAdminBillingAudit, readAdminBillingReviews, readAdminBillingReviewObject } from "@xsaas/saas-server/modules/administration/billing/console/workbench.ts";
import { readBillingWorkspaceHeader, readBillingHistory, readBillingChoices } from "@xsaas/saas-server/modules/administration/billing/workspaces.ts";
import type { AdminFinanceReadCapabilities } from "@xsaas/saas-server/modules/billing/schemas/admin-read-views.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { createApplicationTeamBillingAdministration } from "../teams/billing";
import { createApplicationAdminBillingDependencies } from "./administration";

/** @aiPurpose Supply only finance reads after live staff admission. @aiUsage Invoke inside the transport's trusted cookie-session scope; never cache across invocations. */
export async function createAdminFinanceReadContext({ operation }: { operation: OperationContext }): Promise<{ financeReads: AdminFinanceReadCapabilities }> {
  await operation.authorize();
  const dependencies = createApplicationAdminBillingDependencies();
  return {
    financeReads: {
      readCatalogCollection: (input) => readCatalogCollection({ dependencies, input }),
      readCatalogDetail: (input) => readCatalogDetail({ dependencies, input }),
      readCatalogBindings: ({ locale }) => readCatalogBindings({ dependencies, input: locale }),
      readAdminBillingCatalog: () => readAdminBillingCatalog({ dependencies }),
      readConsolePurchases: (input) => readConsolePurchases({ dependencies, input }),
      readConsolePurchase: (input) => readConsolePurchase({ dependencies, input }),
      readConsolePaymentFacts: (input) => readConsolePaymentFacts({ dependencies, input }),
      readConsoleFulfillments: (input) => readConsoleFulfillments({ dependencies, input }),
      readConsoleFulfillment: (input) => readConsoleFulfillment({ dependencies, input }),
      readConsoleAttempts: (input) => readConsoleAttempts({ dependencies, input }),
      readConsoleSubscriptions: (input) => readConsoleSubscriptions({ dependencies, input }),
      readConsoleOperations: (input) => readConsoleOperations({ dependencies, input }),
      readConsoleOperation: (input) => readConsoleOperation({ dependencies, input }),
      readConsoleAssetGrants: (input) => readConsoleAssetGrants({ dependencies, input }),
      readAdminBillingWorkbench: (input) => readAdminBillingWorkbench({ dependencies, input }),
      readAdminBillingAudit: (input) => readAdminBillingAudit({ dependencies, input }),
      readAdminBillingReviews: (input) => readAdminBillingReviews({ dependencies, input }),
      readAdminBillingReviewObject: (input) => readAdminBillingReviewObject({ dependencies, input }),
      readAssetWorkspaces: (input) => readAssetWorkspaces({ dependencies, input }),
      readCurrentAssets: ({ workspaceId, resource }) => readCurrentAssets({ dependencies, input: { workspaceId, resourceKind: resource?.kind, resourceId: resource?.id } }),
      readBillingWorkspaceHeader: ({ workspaceId }) => readBillingWorkspaceHeader({ dependencies, input: workspaceId }),
      readBillingHistory: (input) => readBillingHistory({ dependencies, input }),
      readBillingChoices: () => readBillingChoices({ dependencies }),
      getAdminTeamBillingRisk: (input) => createApplicationTeamBillingAdministration().getTeamBillingRisk(input),
    },
  };
}
