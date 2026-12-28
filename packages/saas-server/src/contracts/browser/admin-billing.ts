/** @aiPurpose Declare private staff billing operations without publishing HTTP endpoints. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { BillingAdministration } from "@xsaas/saas-server/modules/administration/billing/index.ts";
import type { readAdminCheckoutRecovery, inspectAdminCheckoutRecovery, recoverAdminCheckoutLink } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/service.ts";
import type { recordAdminBillingReview } from "@xsaas/saas-server/modules/administration/billing/console/workbench.ts";
import type { startAdminBillingDraft, cloneAdminBillingDraft, exportAdminBillingDraft } from "@xsaas/saas-server/modules/administration/billing/catalog.ts";
import { billingGrantSchema, billingAdjustmentSchema, billingRevokeSchema, billingRetrySchema, billingDraftStartSchema, billingDraftCloneSchema, billingDraftSchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { checkoutRecoveryLookupSchema, checkoutRecoveryInspectSchema, checkoutLinkRecoverySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { billingReviewCommandSchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";

export const adminBillingBrowserContract = {
  previewBillingGrant: browserOperation({ operationId: "previewBillingGrant", serverAction: "admin-billing", auth: "admin", input: billingGrantSchema, output: type<Awaited<ReturnType<BillingAdministration["previewGrant"]>>>() }),
  executeBillingGrant: browserOperation({ operationId: "executeBillingGrant", serverAction: "admin-billing", auth: "admin", input: billingGrantSchema, output: type<Awaited<ReturnType<BillingAdministration["grantPackage"]>>>() }),
  adjustBillingCredits: browserOperation({ operationId: "adjustBillingCredits", serverAction: "admin-billing", auth: "admin", input: billingAdjustmentSchema, output: type<Awaited<ReturnType<BillingAdministration["adjustCredits"]>>>() }),
  revokeBillingGrant: browserOperation({ operationId: "revokeBillingGrant", serverAction: "admin-billing", auth: "admin", input: billingRevokeSchema, output: type<Awaited<ReturnType<BillingAdministration["revokeGrant"]>>>() }),
  retryCommerceFulfillment: browserOperation({ operationId: "retryCommerceFulfillment", serverAction: "admin-billing", auth: "admin", input: billingRetrySchema, output: type<Awaited<ReturnType<BillingAdministration["retryFulfillment"]>>>() }),
  readCheckoutRecovery: browserOperation({ operationId: "readCheckoutRecovery", serverAction: "admin-billing", auth: "admin", input: checkoutRecoveryLookupSchema, output: type<Awaited<ReturnType<typeof readAdminCheckoutRecovery>>>() }),
  inspectCheckoutRecovery: browserOperation({ operationId: "inspectCheckoutRecovery", serverAction: "admin-billing", auth: "admin", input: checkoutRecoveryInspectSchema, output: type<Awaited<ReturnType<typeof inspectAdminCheckoutRecovery>>>() }),
  recoverCheckoutLink: browserOperation({ operationId: "recoverCheckoutLink", serverAction: "admin-billing", auth: "admin", input: checkoutLinkRecoverySchema, output: type<Awaited<ReturnType<typeof recoverAdminCheckoutLink>>>() }),
  recordBillingReview: browserOperation({ operationId: "recordBillingReview", serverAction: "admin-billing", auth: "admin", input: billingReviewCommandSchema, output: type<Awaited<ReturnType<typeof recordAdminBillingReview>>>() }),
  startBillingDraft: browserOperation({ operationId: "startBillingDraft", serverAction: "admin-billing", auth: "admin", input: billingDraftStartSchema, output: type<Awaited<ReturnType<typeof startAdminBillingDraft>>>() }),
  cloneBillingDraft: browserOperation({ operationId: "cloneBillingDraft", serverAction: "admin-billing", auth: "admin", input: billingDraftCloneSchema, output: type<Awaited<ReturnType<typeof cloneAdminBillingDraft>>>() }),
  exportBillingDraft: browserOperation({ operationId: "exportBillingDraft", serverAction: "admin-billing", auth: "admin", input: billingDraftSchema, output: type<Awaited<ReturnType<typeof exportAdminBillingDraft>>>() }),
};
