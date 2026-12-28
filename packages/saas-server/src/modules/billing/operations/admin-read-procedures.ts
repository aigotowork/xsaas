/** @aiPurpose Bind admitted staff finance reads to explicit capabilities without importing application composition. */
import "server-only";
import { implement } from "@orpc/server";
import { adminFinanceReadsContract } from "@xsaas/saas-server/contracts/browser/admin-finance-reads.ts";
import type { AdminFinanceReadCapabilities } from "@xsaas/saas-server/modules/billing/schemas/admin-read-views.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

interface AdminFinanceReadProcedureContext {
  operation: OperationContext;
  financeReads: AdminFinanceReadCapabilities;
}

const implementation = implement(adminFinanceReadsContract).$context<AdminFinanceReadProcedureContext>().use(operationMiddleware);

/** Staff admission precedes every capability invocation; native readers retain their own object authority. */
export const adminFinanceReadsRouter = implementation.router({
  readCatalogCollection: implementation.readCatalogCollection.handler(({ input, context }) => context.financeReads.readCatalogCollection(input)),
  readCatalogDetail: implementation.readCatalogDetail.handler(({ input, context }) => context.financeReads.readCatalogDetail(input)),
  readCatalogBindings: implementation.readCatalogBindings.handler(({ input, context }) => context.financeReads.readCatalogBindings(input)),
  readAdminBillingCatalog: implementation.readAdminBillingCatalog.handler(({ input, context }) => context.financeReads.readAdminBillingCatalog(input)),
  readConsolePurchases: implementation.readConsolePurchases.handler(({ input, context }) => context.financeReads.readConsolePurchases(input)),
  readConsolePurchase: implementation.readConsolePurchase.handler(({ input, context }) => context.financeReads.readConsolePurchase(input)),
  readConsolePaymentFacts: implementation.readConsolePaymentFacts.handler(({ input, context }) => context.financeReads.readConsolePaymentFacts(input)),
  readConsoleFulfillments: implementation.readConsoleFulfillments.handler(({ input, context }) => context.financeReads.readConsoleFulfillments(input)),
  readConsoleFulfillment: implementation.readConsoleFulfillment.handler(({ input, context }) => context.financeReads.readConsoleFulfillment(input)),
  readConsoleAttempts: implementation.readConsoleAttempts.handler(({ input, context }) => context.financeReads.readConsoleAttempts(input)),
  readConsoleSubscriptions: implementation.readConsoleSubscriptions.handler(({ input, context }) => context.financeReads.readConsoleSubscriptions(input)),
  readConsoleOperations: implementation.readConsoleOperations.handler(({ input, context }) => context.financeReads.readConsoleOperations(input)),
  readConsoleOperation: implementation.readConsoleOperation.handler(({ input, context }) => context.financeReads.readConsoleOperation(input)),
  readConsoleAssetGrants: implementation.readConsoleAssetGrants.handler(({ input, context }) => context.financeReads.readConsoleAssetGrants(input)),
  readAdminBillingWorkbench: implementation.readAdminBillingWorkbench.handler(({ input, context }) => context.financeReads.readAdminBillingWorkbench(input)),
  readAdminBillingAudit: implementation.readAdminBillingAudit.handler(({ input, context }) => context.financeReads.readAdminBillingAudit(input)),
  readAdminBillingReviews: implementation.readAdminBillingReviews.handler(({ input, context }) => context.financeReads.readAdminBillingReviews(input)),
  readAdminBillingReviewObject: implementation.readAdminBillingReviewObject.handler(({ input, context }) => context.financeReads.readAdminBillingReviewObject(input)),
  readAssetWorkspaces: implementation.readAssetWorkspaces.handler(({ input, context }) => context.financeReads.readAssetWorkspaces(input)),
  readCurrentAssets: implementation.readCurrentAssets.handler(({ input, context }) => context.financeReads.readCurrentAssets(input)),
  readBillingWorkspaceHeader: implementation.readBillingWorkspaceHeader.handler(({ input, context }) => context.financeReads.readBillingWorkspaceHeader(input)),
  readBillingHistory: implementation.readBillingHistory.handler(({ input, context }) => context.financeReads.readBillingHistory(input)),
  readBillingChoices: implementation.readBillingChoices.handler(({ input, context }) => context.financeReads.readBillingChoices(input)),
  getAdminTeamBillingRisk: implementation.getAdminTeamBillingRisk.handler(({ input, context }) => context.financeReads.getAdminTeamBillingRisk(input)),
});
