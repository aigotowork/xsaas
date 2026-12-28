/** @aiPurpose Define bounded staff read compositions and narrow native Billing capabilities. */
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { idField, type teamIdParamSchema } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { readAdminBillingCatalog } from "@xsaas/saas-server/modules/administration/billing/catalog.ts";
import type { readAssetWorkspaces, readCurrentAssets, readConsoleOperations, readConsoleOperation, readConsoleAssetGrants } from "@xsaas/saas-server/modules/administration/billing/console/assets.ts";
import type { readCatalogCollection, readCatalogDetail, readCatalogBindings } from "@xsaas/saas-server/modules/administration/billing/console/catalog.ts";
import type { readConsolePurchases, readConsolePurchase, readConsolePaymentFacts, readConsoleFulfillments, readConsoleFulfillment, readConsoleAttempts, readConsoleSubscriptions } from "@xsaas/saas-server/modules/administration/billing/console/commerce.ts";
import type { readAdminBillingWorkbench, readAdminBillingAudit, readAdminBillingReviews, readAdminBillingReviewObject } from "@xsaas/saas-server/modules/administration/billing/console/workbench.ts";
import type { readBillingWorkspaceHeader, readBillingHistory, readBillingChoices } from "@xsaas/saas-server/modules/administration/billing/workspaces.ts";
import type { TeamBillingAdministration } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import { type billingTargetSchema, catalogDocumentSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { billingHistorySchema } from "./billing-admin.schema";
import { catalogConsoleQuerySchema, catalogIdentitySchema } from "./catalog-console.schema";
import { type assetWorkspaceQuerySchema, operationLookupSchema, type operationQuerySchema } from "./console/assets";
import { billingQueryEntries, billingQueryPageSchema } from "./console/common";
import type { purchaseQuerySchema, purchaseLookupSchema, paymentFactQuerySchema, fulfillmentQuerySchema, fulfillmentLookupSchema, fulfillmentAttemptQuerySchema, subscriptionQuerySchema } from "./console/commerce";
import { type billingAuditQuerySchema, type billingExceptionQuerySchema, billingReviewQuerySchema, billingReviewSubjectSchema } from "./console/workbench";

export const adminFinanceEmptyReadSchema = z.strictObject({});
export const adminCatalogCollectionReadSchema = z.strictObject({ locale: z.enum(LOCALES), query: catalogConsoleQuerySchema });
export const adminCatalogDetailReadSchema = z.strictObject({ locale: z.enum(LOCALES), identity: catalogIdentitySchema });
export const adminCatalogBindingsReadSchema = z.strictObject({ locale: z.enum(LOCALES) });
export const adminAssetGrantsReadSchema = z.strictObject(billingQueryEntries);
export const adminOperationDetailReadSchema = z.strictObject({
  input: operationLookupSchema,
  allocationsCursor: billingQueryPageSchema.shape.cursor,
  eventsCursor: billingQueryPageSchema.shape.cursor,
  ledgerCursor: billingQueryPageSchema.shape.cursor,
});
export const adminBillingReviewObjectReadSchema = z.strictObject({ subject: billingReviewSubjectSchema, reviews: billingReviewQuerySchema });
export const adminBillingWorkspaceReadSchema = z.strictObject({ workspaceId: idField() });
export const adminBillingHistoryReadSchema = z.strictObject({ workspaceId: idField(), input: billingHistorySchema });

export const adminBillingWorkspaceHeaderViewSchema: z.ZodType<Awaited<ReturnType<typeof readBillingWorkspaceHeader>>> = z.strictObject({ id: z.string(), name: z.string(), slug: z.string() });
export const adminBillingChoicesViewSchema: z.ZodType<Awaited<ReturnType<typeof readBillingChoices>>> = z.strictObject({ packages: catalogDocumentSchema.shape.packages, wallets: catalogDocumentSchema.shape.wallets });

/** Native readers own financial projections; this capability never exposes their runtime or repositories. */
export interface AdminFinanceReadCapabilities {
  readCatalogCollection(input: z.output<typeof adminCatalogCollectionReadSchema>): ReturnType<typeof readCatalogCollection>;
  readCatalogDetail(input: z.output<typeof adminCatalogDetailReadSchema>): ReturnType<typeof readCatalogDetail>;
  readCatalogBindings(input: z.output<typeof adminCatalogBindingsReadSchema>): ReturnType<typeof readCatalogBindings>;
  readAdminBillingCatalog(input: z.output<typeof adminFinanceEmptyReadSchema>): ReturnType<typeof readAdminBillingCatalog>;
  readConsolePurchases(input: z.output<typeof purchaseQuerySchema>): ReturnType<typeof readConsolePurchases>;
  readConsolePurchase(input: z.output<typeof purchaseLookupSchema>): ReturnType<typeof readConsolePurchase>;
  readConsolePaymentFacts(input: z.output<typeof paymentFactQuerySchema>): ReturnType<typeof readConsolePaymentFacts>;
  readConsoleFulfillments(input: z.output<typeof fulfillmentQuerySchema>): ReturnType<typeof readConsoleFulfillments>;
  readConsoleFulfillment(input: z.output<typeof fulfillmentLookupSchema>): ReturnType<typeof readConsoleFulfillment>;
  readConsoleAttempts(input: z.output<typeof fulfillmentAttemptQuerySchema>): ReturnType<typeof readConsoleAttempts>;
  readConsoleSubscriptions(input: z.output<typeof subscriptionQuerySchema>): ReturnType<typeof readConsoleSubscriptions>;
  readConsoleOperations(input: z.output<typeof operationQuerySchema>): ReturnType<typeof readConsoleOperations>;
  readConsoleOperation(input: z.output<typeof adminOperationDetailReadSchema>): ReturnType<typeof readConsoleOperation>;
  readConsoleAssetGrants(input: z.output<typeof adminAssetGrantsReadSchema>): ReturnType<typeof readConsoleAssetGrants>;
  readAdminBillingWorkbench(input: z.output<typeof billingExceptionQuerySchema>): ReturnType<typeof readAdminBillingWorkbench>;
  readAdminBillingAudit(input: z.output<typeof billingAuditQuerySchema>): ReturnType<typeof readAdminBillingAudit>;
  readAdminBillingReviews(input: z.output<typeof billingReviewQuerySchema>): ReturnType<typeof readAdminBillingReviews>;
  readAdminBillingReviewObject(input: z.output<typeof adminBillingReviewObjectReadSchema>): ReturnType<typeof readAdminBillingReviewObject>;
  readAssetWorkspaces(input: z.output<typeof assetWorkspaceQuerySchema>): ReturnType<typeof readAssetWorkspaces>;
  readCurrentAssets(input: z.output<typeof billingTargetSchema>): ReturnType<typeof readCurrentAssets>;
  readBillingWorkspaceHeader(input: z.output<typeof adminBillingWorkspaceReadSchema>): ReturnType<typeof readBillingWorkspaceHeader>;
  readBillingHistory(input: z.output<typeof adminBillingHistoryReadSchema>): ReturnType<typeof readBillingHistory>;
  readBillingChoices(input: z.output<typeof adminFinanceEmptyReadSchema>): ReturnType<typeof readBillingChoices>;
  getAdminTeamBillingRisk(input: z.output<typeof teamIdParamSchema>): ReturnType<TeamBillingAdministration["getTeamBillingRisk"]>;
}
