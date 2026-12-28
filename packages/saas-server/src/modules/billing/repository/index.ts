/** @aiPurpose Expose Billing persistence factories and their native contracts. */
export { createBillingSourceAssetRepo } from "./source-assets";
export { createTeamBillingRepo } from "./team-subscriptions";
export { createBillingCommerceRepo } from "./client";
export type { BillingAnalyticsCheckout, BillingAnalyticsFact, BillingAnalyticsSourcesRepo, BillingCommerceRepo, BillingPaymentFactsRepo, BillingSourceAssetRepo, TeamBillingRepo } from "./contracts";

export { createBillingLedgerRepo } from "./ledger";
export { buildPromotionSourceClosure } from "./source-closure";
export { buildBillingEvent } from "./ledger-statements";
export type { BillingStatement } from "./statements";
export type { BillingLedgerRepo, BillingLedgerIntent } from "./contracts";

export type { PurchaseOrderSnapshotRepo } from "./contracts";

export { createBillingSubscriptionRepo } from "./subscriptions";
export type { BillingSubscriptionRepo } from "./contracts";

export { MAX_SNAPSHOTS_PER_PAYMENT } from "./payment-facts";

export type { BillingReviewReceipt } from "./contracts";
