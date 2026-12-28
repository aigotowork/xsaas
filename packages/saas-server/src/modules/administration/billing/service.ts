/** @aiPurpose Bind live staff authority and explicitly supplied Billing dependencies to native administration. */
import "server-only";
import type { BillingAdministration } from "./contracts";
import type { AdminBillingDependencies } from "./ports";
import { previewAdminBillingGrant, executeAdminBillingGrant, adjustAdminBillingCredits, revokeAdminBillingGrant, retryAdminBillingFulfillment } from "./mutations";
import { readAdminFulfillment, readAdminBillingOperation, readBillingHistory } from "./workspaces";

export function createBillingAdministration({ dependencies }: { dependencies: AdminBillingDependencies }): BillingAdministration {
  return {
    previewGrant: (input) => previewAdminBillingGrant({ dependencies, input }),
    grantPackage: (input) => executeAdminBillingGrant({ dependencies, input }),
    adjustCredits: (input) => adjustAdminBillingCredits({ dependencies, input }),
    revokeGrant: (input) => revokeAdminBillingGrant({ dependencies, input }),
    retryFulfillment: (input) => retryAdminBillingFulfillment({ dependencies, input }),
    getFulfillment: (input) => readAdminFulfillment({ dependencies, input }),
    getOperation: (input) => readAdminBillingOperation({ dependencies, input }),
    getHistory: (input) => readBillingHistory({ dependencies, input }),
  };
}
