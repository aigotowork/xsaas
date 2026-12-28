/** @aiPurpose Native customer, trusted execution and source-delivery capabilities. */
import type { BillingTarget, DefinitionRef, UsageQuote } from "./catalog/contracts";
import type { EntitlementCheck, LegacyBillingTeam } from "./entitlements/contracts";
import type { BillingHistoryInput, BillingOperationLookup, BillingTimelinePage, BillingUsagePage, BillingUsageRecord, BillingWorkspaceSummary } from "./history/contracts";
import type { BalanceCharge, BillingCommand, BillingPage, CommitCommand, LedgerFailureCode, ReleaseInput, ReservationCommand, UsageOperation } from "./ledger/contracts";
import type { CheckoutDiscountSelection } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";
import type { PurchaseSummary } from "./commerce/contracts";
import type { Fulfillment, GrantFromSourceInput, GrantPreview, GrantResult, RevokeFromSourceInput, RevokeFromSourceResult } from "./fulfillment/contracts";
import type { ReverseFromSourceInput, ReverseFromSourceResult } from "./fulfillment/reversal-contracts";


export interface BillingCustomer {
  entitlements: {
    getSummary(input: { target: BillingTarget }): Promise<BillingWorkspaceSummary>;
    check(input: { target: BillingTarget; entitlementRef: DefinitionRef; additional?: number }): Promise<EntitlementCheck>;
    admitCapacity(input: { target: BillingTarget; entitlementRef: DefinitionRef; requestKey: string }): Promise<{ admitted: boolean; evidence: string }>;
  };
  commerce: {
    startCheckout(input: BillingCheckoutInput): Promise<{ purchaseId: string; payment: PurchaseSummary["status"]; url: string | null }>;
  };
  history: {
    listUsage(input: BillingHistoryInput): Promise<BillingUsagePage>;
    listEvents(input: BillingHistoryInput): Promise<BillingTimelinePage>;
    getOperation(input: BillingOperationLookup): Promise<BillingUsageRecord | null>;
    listPurchases(input: BillingTargetPage): Promise<BillingPage<PurchaseSummary>>;
    listFulfillments(input: BillingTargetPage): Promise<BillingPage<BillingFulfillmentSummary>>;
  };
}

export interface BillingTargetPage { target: BillingTarget; cursor?: string; limit?: number }
export interface BillingCheckoutInput {
  target: BillingTarget;
  productRef: DefinitionRef;
  quantity: number;
  requestKey: string;
  discount?: CheckoutDiscountSelection;
  analyticsContextId?: string | null;
}
export interface BillingFulfillmentSummary {
  id: string;
  status: Fulfillment["status"];
  packageRef: DefinitionRef;
  startsAt: number;
  expiresAt: number | null;
  sourceKind: "purchase" | "manual" | "promotion";
}
export type BillingUsageFailure = LedgerFailureCode | "permission_denied" | "feature_unavailable"
  | "meter_unavailable" | "meter_ambiguous" | "quota_period_unavailable" | "quota_period_ambiguous" | "invalid_usage" | "execution_mismatch";
export type BillingUsageResult<T> = { ok: true; value: T } | { ok: false; code: BillingUsageFailure };
export interface TrustedUsageInput extends BillingCommand { meter: DefinitionRef; businessOperation: string; upperBound: number }
export interface TrustedUsageQuote extends UsageQuote { approvedCharges: BalanceCharge[] }

/** Business owners prove the durable execution authority; bearer principals are refused. */
export interface BillingUsage {
  quote(input: BillingCommand & { meter: DefinitionRef; usage: number }): Promise<BillingUsageResult<TrustedUsageQuote>>;
  reserve(input: TrustedUsageInput): Promise<BillingUsageResult<UsageOperation>>;
  consume(input: TrustedUsageInput): Promise<BillingUsageResult<UsageOperation>>;
  extend(input: ReservationCommand & { upperBound: number }): Promise<BillingUsageResult<UsageOperation>>;
  commit(input: CommitCommand & { executionId: string }): Promise<BillingUsageResult<UsageOperation>>;
  release(input: ReleaseInput): Promise<BillingUsageResult<UsageOperation>>;
  markStarted(input: ReservationCommand & { evidence: string }): Promise<BillingUsageResult<UsageOperation>>;
  markUnknown(input: ReservationCommand & { evidence: string }): Promise<BillingUsageResult<UsageOperation>>;
  getOperation(input: { target: BillingTarget; operationId?: string; requestKey?: string }): Promise<UsageOperation | null>;
}

/** Permanent reward identity, original terms/times and cumulative reversal remain authoritative. */
export interface BillingSources {
  preview(input: GrantFromSourceInput): GrantPreview;
  grant(input: GrantFromSourceInput): Promise<GrantResult>;
  hold(input: RevokeFromSourceInput): Promise<GrantResult>;
  revoke(input: RevokeFromSourceInput): Promise<RevokeFromSourceResult>;
  reverse(input: ReverseFromSourceInput): Promise<ReverseFromSourceResult>;
}
export interface BillingWorkspaceLimits {
  getWorkspaceLimits(input: { workspaceId: string; legacyTeam?: LegacyBillingTeam }): Promise<{ seats: number; projects: number }>;
}
export interface BillingMaintenance {
  recoverPayments(): Promise<number>;
  ensureDueGrants(): Promise<number>;
}
export interface BillingService {
  customer: BillingCustomer;
  usage: BillingUsage;
  sources: BillingSources;
  workspaceLimits: BillingWorkspaceLimits;
  maintenance: BillingMaintenance;
}

export interface BillingTeamSummary {
  planId: string;
  planName: string;
  status: string | null;
  interval: string | null;
  addons: Record<string, number>;
  planExpiresAt: string | null;
  cancelAtPeriodEnd: boolean;
  needsPaymentAction: boolean;
}
export interface BillingTeamReader {
  getSummary(input: { teamId: string }): Promise<BillingTeamSummary>;
}
