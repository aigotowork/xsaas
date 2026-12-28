import type { AdminBillingDependencies } from "../ports";
/** @aiPurpose Authorize staff commerce queries and cache contextual detail reads by primitive identity. */
import "server-only";
import { cache } from "react";
import { listAdminPurchases, getAdminPurchase, listAdminPaymentFacts, listAdminFulfillments, getAdminFulfillment, listAdminFulfillmentAttempts, listAdminSubscriptions, lookupBillingObject, type BillingObjectLookupInput, type FulfillmentAttemptQueryInput, type FulfillmentQueryInput, type PaymentFactQueryInput, type PurchaseLookupInput, type PurchaseQueryInput, type SubscriptionQueryInput, type BillingQueryScope } from "@xsaas/saas-server/modules/billing/queries/index.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { billingQueryScopeSchema } from "@xsaas/saas-server/modules/billing/schemas/console/common.ts";
import { requireAdminBillingTarget, readBillingWorkspaceHeader } from "../workspaces";

export async function readConsolePurchases({ dependencies, input }: { dependencies: AdminBillingDependencies; input: PurchaseQueryInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return listAdminPurchases({ input, runtime: dependencies.runtime });
}

export async function readConsolePurchase({ dependencies, input }: { dependencies: AdminBillingDependencies; input: PurchaseLookupInput }) {
  await dependencies.requireAdmin();
  return readConsolePurchaseCached(dependencies, input.purchaseId, canonical(input.scope));
}

export async function readConsolePaymentFacts({ dependencies, input }: { dependencies: AdminBillingDependencies; input: PaymentFactQueryInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return listAdminPaymentFacts({ input, runtime: dependencies.runtime });
}

export async function readConsoleFulfillments({ dependencies, input }: { dependencies: AdminBillingDependencies; input: FulfillmentQueryInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return listAdminFulfillments({ input, runtime: dependencies.runtime });
}

export async function readConsoleFulfillment({ dependencies, input }: { dependencies: AdminBillingDependencies; input: { fulfillmentId: string; scope: BillingQueryScope } }) {
  await dependencies.requireAdmin();
  return readConsoleFulfillmentCached(dependencies, input.fulfillmentId, canonical(input.scope));
}

export async function readConsoleAttempts({ dependencies, input }: { dependencies: AdminBillingDependencies; input: FulfillmentAttemptQueryInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return listAdminFulfillmentAttempts({ input, runtime: dependencies.runtime });
}

export async function readConsoleSubscriptions({ dependencies, input }: { dependencies: AdminBillingDependencies; input: SubscriptionQueryInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return listAdminSubscriptions({ input, runtime: dependencies.runtime });
}

export async function lookupConsoleBillingObject({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingObjectLookupInput }) {
  await authorizeScope({ dependencies, scope: input.scope });
  return lookupBillingObject({ input, runtime: dependencies.runtime });
}

async function authorizeScope({ dependencies, scope }: { dependencies: AdminBillingDependencies; scope: BillingQueryScope }) {
  await dependencies.requireAdmin();
  if (scope.kind === "target") {
    await requireAdminBillingTarget({ dependencies, input: scope.target });
  } else if (scope.kind === "workspace") {
    await readBillingWorkspaceHeader({ dependencies, input: scope.workspaceId });
  }
}

const readConsolePurchaseCached = cache(async (dependencies: AdminBillingDependencies, purchaseId: string, scopeJson: string) => {
  const scope = billingQueryScopeSchema.parse(JSON.parse(scopeJson));
  await authorizeScope({ dependencies, scope });
  return getAdminPurchase({ input: { purchaseId, scope }, runtime: dependencies.runtime });
});

const readConsoleFulfillmentCached = cache(async (dependencies: AdminBillingDependencies, fulfillmentId: string, scopeJson: string) => {
  const scope = billingQueryScopeSchema.parse(JSON.parse(scopeJson));
  await authorizeScope({ dependencies, scope });
  return getAdminFulfillment({ input: { fulfillmentId, scope }, runtime: dependencies.runtime });
});
