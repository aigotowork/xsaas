/** @aiPurpose Unified in-process billing interface for authorized reads, checkout and trusted execution. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { billingCheckoutBodySchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";
import type { BillingAdapters } from "./access/contracts";
import type { BillingTarget, DefinitionRef } from "./catalog/contracts";
import { sameRef } from "./commerce/bindings";
import type { CommerceRuntime } from "./commerce/runtime";
import { startCheckout } from "./commerce/service";
import { check, getWorkspaceLimits } from "./entitlements/service";
import { getBillingOperation, getBillingSummary, listBillingEvents, listBillingFulfillments, listBillingPurchases, listBillingUsage } from "./history/service";
import type { BillingHistoryInput, BillingOperationLookup } from "./history/contracts";
import { createBillingUsage } from "./access/usage";
import type { BillingService } from "./contracts";
import type { BillingAccess } from "./ports";

import { grantFromSource, previewGrantFromSource, holdFromSource, revokeFromSource, ensureDueGrants } from "./fulfillment/service";
import { reverseFromSource } from "./fulfillment/reversal";
import { recoverPaidPurchases } from "./commerce/payments";

/** @aiPurpose Compose actual domain services with the product's registered business adapters. @aiUsage User readers and commerce enforce live authorization; usage is trusted server-only and receives verified actor/execution authority. */
export function createBillingService({ adapters, runtime, access, enabled, returnUrl }: {
  adapters: BillingAdapters;
  runtime: CommerceRuntime;
  access: BillingAccess;
  enabled: boolean;
  returnUrl: string;
}): BillingService {
  return {
    customer: {
      entitlements: {
        getSummary: (input: { target: BillingTarget }) => getBillingSummary({ ...input, access, enabled, runtime }),
        async check(input: { target: BillingTarget; entitlementRef: DefinitionRef; additional?: number }) {
          const { target } = await access.authorize({ target: input.target, intent: "use" });
          const collector = adapters.capacities.find((item) => sameRef({ first: item.entitlement, second: input.entitlementRef }));
          const amount = collector ? await collector.collect({ target }) + (input.additional ?? 0) : input.additional;
          return check({ target, entitlementRef: input.entitlementRef, amount, runtime });
        },
        async admitCapacity(input: { target: BillingTarget; entitlementRef: DefinitionRef; requestKey: string }) {
          const { target } = await access.authorize({ target: input.target, intent: "use" });
          const collector = adapters.capacities.find((item) => sameRef({ first: item.entitlement, second: input.entitlementRef }));
          if (!collector) {
            return { admitted: false, evidence: "capacity_adapter_missing" };
          }
          const decision = await check({ target, entitlementRef: input.entitlementRef, amount: 0, runtime });
          if (!decision.allowed || decision.entitlement?.kind !== "capacity") {
            return { admitted: false, evidence: decision.code };
          }
          return collector.admission.admit({ target, entitlement: input.entitlementRef, maximum: decision.entitlement.amount, requestKey: input.requestKey });
        },
      },
      commerce: {
        async startCheckout(input) {
          const authorized = await access.authorize({ target: input.target, intent: "purchase" });
          if (!enabled) {
            throw new ActionError("PRECONDITION_FAILED", { key: "Client.BillingPlatform.errorBillingDisabled" });
          }
          const parsed = billingCheckoutBodySchema.safeParse({
            productRef: input.productRef, quantity: input.quantity, requestKey: input.requestKey,
            resource: authorized.target.resource,
            discount: input.discount,
          });
          if (!parsed.success) {
            throw new ActionError("BAD_REQUEST", { key: "Client.BillingPlatform.errorPurchaseUnavailable" });
          }
          const query = new URLSearchParams({ workspaceId: authorized.target.workspaceId });
          if (authorized.target.resource) {
            query.set("resourceKind", authorized.target.resource.kind);
            query.set("resourceId", authorized.target.resource.id);
          }
          try {
            const result = await startCheckout({
              productRef: parsed.data.productRef, quantity: parsed.data.quantity,
              requestKey: parsed.data.requestKey, target: authorized.target, actorId: authorized.actor.id,
              discount: parsed.data.discount,
              returnUrl: `${returnUrl}?${query}`, analyticsContextId: input.analyticsContextId, runtime,
            });
            return { purchaseId: result.purchase.id, payment: result.payment, url: result.url };
          } catch (error) {
            if (error instanceof ActionError && error.code === "billing_request_conflict") {
              throw new ActionError("CONFLICT", { key: "Client.BillingPlatform.errorRequestConflict" });
            }
            if (error instanceof ActionError && error.code.startsWith("billing_") && error.code !== "billing_provider_unavailable") {
              throw new ActionError("PRECONDITION_FAILED", { key: "Client.BillingPlatform.errorPurchaseUnavailable" });
            }
            throw new ActionError("PRECONDITION_FAILED", { key: "Client.BillingPlatform.errorProviderUnavailable" });
          }
        },
      },
      history: {
        listUsage: (input: BillingHistoryInput) => listBillingUsage({ ...input, access, runtime }),
        listEvents: (input: BillingHistoryInput) => listBillingEvents({ ...input, access, runtime }),
        getOperation: (input: BillingOperationLookup) => getBillingOperation({ ...input, access, runtime }),
        listPurchases: (input: { target: BillingTarget; cursor?: string; limit?: number }) => listBillingPurchases({ ...input, access, runtime }),
        listFulfillments: (input: { target: BillingTarget; cursor?: string; limit?: number }) => listBillingFulfillments({ ...input, access, runtime }),
      },
    },
    usage: createBillingUsage({ adapters, runtime, access }),
    sources: {
      preview: (input) => previewGrantFromSource({ ...input, runtime }),
      grant: (input) => grantFromSource({ ...input, runtime }),
      hold: (input) => holdFromSource({ ...input, runtime }),
      revoke: (input) => revokeFromSource({ ...input, runtime }),
      reverse: (input) => reverseFromSource({ ...input, runtime }),
    },
    workspaceLimits: { getWorkspaceLimits: (input) => getWorkspaceLimits({ ...input, runtime }) },
    maintenance: {
      recoverPayments: () => recoverPaidPurchases({ runtime }),
      ensureDueGrants: () => ensureDueGrants({ runtime }),
    },
  };
}
