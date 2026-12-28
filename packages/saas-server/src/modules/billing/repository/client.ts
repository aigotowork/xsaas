/** @aiPurpose Compose semantic Billing persistence capabilities for an injected request session. */
import type { BillingDatabase } from "./database";
import type { BillingCommerceRepo } from "./contracts";
import { createBillingAnalyticsSourcesRepo } from "./analytics-sources";
import { createBillingPaymentFactsRepo } from "./payment-facts";
import { createBillingEntitlementRepo } from "./entitlements";
import { createPurchaseOrderSnapshotRepo } from "./order-snapshots";
import { createBillingProviderFactsRepo } from "./provider-facts";
import { createBillingStaffQueriesRepo } from "./staff-queries";
import { createBillingReviewRepo } from "./reviews";
import { createBillingCheckoutRepo } from "./checkout";
import { createBillingPaymentsRepo } from "./payments";
import { createBillingLedgerRepo } from "./ledger";
import { createBillingFulfillmentRepo } from "./fulfillment";
import { createBillingSourceAssetRepo } from "./source-assets";

/** @aiPurpose Create the Billing commerce Repo from an application-selected D1 session. */
export function createBillingCommerceRepo({ db }: { db: BillingDatabase }): BillingCommerceRepo {
  return { reviews: createBillingReviewRepo({ db }), queries: createBillingStaffQueriesRepo({ db }), providerFacts: createBillingProviderFactsRepo({ db }), entitlements: createBillingEntitlementRepo({ db }), orderSnapshots: createPurchaseOrderSnapshotRepo({ db }), checkout: createBillingCheckoutRepo({ db }), payments: createBillingPaymentsRepo({ db }), ledger: createBillingLedgerRepo({ db }), fulfillment: createBillingFulfillmentRepo({ db }), paymentFacts: createBillingPaymentFactsRepo({ db }), analyticsSources: createBillingAnalyticsSourcesRepo({ db }),
    sourceAssets: createBillingSourceAssetRepo({ db }) };
}
