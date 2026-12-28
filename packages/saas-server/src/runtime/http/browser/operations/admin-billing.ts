/** @aiPurpose Bind private staff billing commands and their browser cache effects to existing services. */
import "server-only";
import { implement } from "@orpc/server";
import { adminBillingBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-billing.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { BillingAdministration, AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/index.ts";
import { readAdminCheckoutRecovery, inspectAdminCheckoutRecovery, recoverAdminCheckoutLink } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/service.ts";
import { recordAdminBillingReview } from "@xsaas/saas-server/modules/administration/billing/console/workbench.ts";
import { startAdminBillingDraft, cloneAdminBillingDraft, exportAdminBillingDraft } from "@xsaas/saas-server/modules/administration/billing/catalog.ts";

const implementation = implement(adminBillingBrowserContract).$context<{ operation: OperationContext; billingAdministration: BillingAdministration; billingDependencies: AdminBillingDependencies }>().use(operationMiddleware);

export const adminBillingBrowserRouter = implementation.router({
  previewBillingGrant: implementation.previewBillingGrant.handler(({ input, context }) => context.billingAdministration.previewGrant(input)),
  executeBillingGrant: implementation.executeBillingGrant.handler(async ({ input, context }) => {
    const result = await context.billingAdministration.grantPackage(input);

    return result;
  }),
  adjustBillingCredits: implementation.adjustBillingCredits.handler(async ({ input, context }) => {
    const result = await context.billingAdministration.adjustCredits(input);

    return result;
  }),
  revokeBillingGrant: implementation.revokeBillingGrant.handler(async ({ input, context }) => {
    const result = await context.billingAdministration.revokeGrant(input);

    return result;
  }),
  retryCommerceFulfillment: implementation.retryCommerceFulfillment.handler(async ({ input, context }) => {
    const result = await context.billingAdministration.retryFulfillment(input);

    return result;
  }),
  readCheckoutRecovery: implementation.readCheckoutRecovery.handler(({ input, context }) => readAdminCheckoutRecovery({ dependencies: context.billingDependencies, input })),
  inspectCheckoutRecovery: implementation.inspectCheckoutRecovery.handler(({ input, context }) => inspectAdminCheckoutRecovery({ dependencies: context.billingDependencies, input })),
  recoverCheckoutLink: implementation.recoverCheckoutLink.handler(({ input, context }) => recoverAdminCheckoutLink({ dependencies: context.billingDependencies, input })),
  recordBillingReview: implementation.recordBillingReview.handler(async ({ input, context }) => {
    const result = await recordAdminBillingReview({ dependencies: context.billingDependencies, input });

    return result;
  }),
  startBillingDraft: implementation.startBillingDraft.handler(({ input, context }) => startAdminBillingDraft({ dependencies: context.billingDependencies, input })),
  cloneBillingDraft: implementation.cloneBillingDraft.handler(({ input, context }) => cloneAdminBillingDraft({ dependencies: context.billingDependencies, input })),
  exportBillingDraft: implementation.exportBillingDraft.handler(({ input, context }) => exportAdminBillingDraft({ dependencies: context.billingDependencies, input })),
});

