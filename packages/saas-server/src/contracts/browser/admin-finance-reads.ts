/** @aiPurpose Declare missing staff financial screen reads without duplicating native billing operations. */
import { type, type InferContractRouterInputs, type InferContractRouterOutputs } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { teamIdParamSchema } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { adminFinanceEmptyReadSchema, adminCatalogCollectionReadSchema, adminCatalogDetailReadSchema, adminCatalogBindingsReadSchema, adminAssetGrantsReadSchema, adminOperationDetailReadSchema, adminBillingReviewObjectReadSchema, adminBillingWorkspaceReadSchema, adminBillingHistoryReadSchema, adminBillingWorkspaceHeaderViewSchema, adminBillingChoicesViewSchema, type AdminFinanceReadCapabilities } from "@xsaas/saas-server/modules/billing/schemas/admin-read-views.ts";
import { assetWorkspaceQuerySchema, operationQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import { purchaseQuerySchema, purchaseLookupSchema, paymentFactQuerySchema, fulfillmentQuerySchema, fulfillmentLookupSchema, fulfillmentAttemptQuerySchema, subscriptionQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";
import { billingAuditQuerySchema, billingExceptionQuerySchema, billingReviewQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";

const READ_POLICY = { auth: "admin", serverAction: "admin-finance-reads", browserAction: false } as const;

/** Native financial aggregates retain static contracts; only declared Zod outputs perform runtime validation. */
export const adminFinanceReadsContract = {
  readCatalogCollection: browserOperation({ operationId: "readCatalogCollection", ...READ_POLICY, input: adminCatalogCollectionReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readCatalogCollection"]>>>() }),
  readCatalogDetail: browserOperation({ operationId: "readCatalogDetail", ...READ_POLICY, input: adminCatalogDetailReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readCatalogDetail"]>>>() }),
  readCatalogBindings: browserOperation({ operationId: "readCatalogBindings", ...READ_POLICY, input: adminCatalogBindingsReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readCatalogBindings"]>>>() }),
  readAdminBillingCatalog: browserOperation({ operationId: "readAdminBillingCatalog", ...READ_POLICY, input: adminFinanceEmptyReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAdminBillingCatalog"]>>>() }),
  readConsolePurchases: browserOperation({ operationId: "readConsolePurchases", ...READ_POLICY, input: purchaseQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsolePurchases"]>>>() }),
  readConsolePurchase: browserOperation({ operationId: "readConsolePurchase", ...READ_POLICY, input: purchaseLookupSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsolePurchase"]>>>() }),
  readConsolePaymentFacts: browserOperation({ operationId: "readConsolePaymentFacts", ...READ_POLICY, input: paymentFactQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsolePaymentFacts"]>>>() }),
  readConsoleFulfillments: browserOperation({ operationId: "readConsoleFulfillments", ...READ_POLICY, input: fulfillmentQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleFulfillments"]>>>() }),
  readConsoleFulfillment: browserOperation({ operationId: "readConsoleFulfillment", ...READ_POLICY, input: fulfillmentLookupSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleFulfillment"]>>>() }),
  readConsoleAttempts: browserOperation({ operationId: "readConsoleAttempts", ...READ_POLICY, input: fulfillmentAttemptQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleAttempts"]>>>() }),
  readConsoleSubscriptions: browserOperation({ operationId: "readConsoleSubscriptions", ...READ_POLICY, input: subscriptionQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleSubscriptions"]>>>() }),
  readConsoleOperations: browserOperation({ operationId: "readConsoleOperations", ...READ_POLICY, input: operationQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleOperations"]>>>() }),
  readConsoleOperation: browserOperation({ operationId: "readConsoleOperation", ...READ_POLICY, input: adminOperationDetailReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleOperation"]>>>() }),
  readConsoleAssetGrants: browserOperation({ operationId: "readConsoleAssetGrants", ...READ_POLICY, input: adminAssetGrantsReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readConsoleAssetGrants"]>>>() }),
  readAdminBillingWorkbench: browserOperation({ operationId: "readAdminBillingWorkbench", ...READ_POLICY, input: billingExceptionQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAdminBillingWorkbench"]>>>() }),
  readAdminBillingAudit: browserOperation({ operationId: "readAdminBillingAudit", ...READ_POLICY, input: billingAuditQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAdminBillingAudit"]>>>() }),
  readAdminBillingReviews: browserOperation({ operationId: "readAdminBillingReviews", ...READ_POLICY, input: billingReviewQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAdminBillingReviews"]>>>() }),
  readAdminBillingReviewObject: browserOperation({ operationId: "readAdminBillingReviewObject", ...READ_POLICY, input: adminBillingReviewObjectReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAdminBillingReviewObject"]>>>() }),
  readAssetWorkspaces: browserOperation({ operationId: "readAssetWorkspaces", ...READ_POLICY, input: assetWorkspaceQuerySchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readAssetWorkspaces"]>>>() }),
  readCurrentAssets: browserOperation({ operationId: "readCurrentAssets", ...READ_POLICY, input: billingTargetSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readCurrentAssets"]>>>() }),
  readBillingWorkspaceHeader: browserOperation({ operationId: "readBillingWorkspaceHeader", ...READ_POLICY, input: adminBillingWorkspaceReadSchema, output: adminBillingWorkspaceHeaderViewSchema }),
  readBillingHistory: browserOperation({ operationId: "readBillingHistory", ...READ_POLICY, input: adminBillingHistoryReadSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["readBillingHistory"]>>>() }),
  readBillingChoices: browserOperation({ operationId: "readBillingChoices", ...READ_POLICY, input: adminFinanceEmptyReadSchema, output: adminBillingChoicesViewSchema }),
  getAdminTeamBillingRisk: browserOperation({ operationId: "getAdminTeamBillingRisk", ...READ_POLICY, input: teamIdParamSchema, output: type<Awaited<ReturnType<AdminFinanceReadCapabilities["getAdminTeamBillingRisk"]>>>() }),
};

export type AdminFinanceReadInputs = InferContractRouterInputs<typeof adminFinanceReadsContract>;
export type AdminFinanceReadOutputs = InferContractRouterOutputs<typeof adminFinanceReadsContract>;
