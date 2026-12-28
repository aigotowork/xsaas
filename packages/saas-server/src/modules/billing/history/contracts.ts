/** @aiPurpose Customer-safe billing reads at operation, event and grant grain. */
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import type { EffectiveEntitlement } from "../entitlements/contracts";
import type { BalanceCharge, BalanceSummary, BillingEventChange, BillingPage, OperationState, PageInput, UsageOperation } from "../ledger/contracts";

export interface BillingUsageRecord {
  operationId: string;
  businessOperation: string;
  resource: BillingTarget["resource"];
  meter: DefinitionRef;
  upperBound: number;
  actualUsage: number | null;
  charges: BalanceCharge[];
  settledCharges: BalanceCharge[];
  state: OperationState;
  createdAt: number;
  updatedAt: number;
}

interface BillingTimelineEvent {
  eventId: string;
  type: string;
  operationId: string | null;
  grantId: string | null;
  sourceKind: "promotion" | null;
  change: Extract<BillingEventChange, { kind: "usage" | "grant" | "balance" }>;
  occurredAt: number;
  createdAt: number;
}

interface BillingGrantSummary {
  id: string;
  packageRef: DefinitionRef;
  entitlementRef: DefinitionRef;
  kind: "feature" | "capacity" | "period_quota" | "credit_grant";
  amount: number;
  startsAt: number;
  expiresAt: number | null;
  status: "scheduled" | "active" | "expired" | "revoked";
  sourceKind: "purchase" | "subscription" | "manual" | "baseline" | "promotion" | "legacy";
}

export interface BillingWorkspaceSummary {
  enabled: boolean;
  target: BillingTarget;
  entitlements: EffectiveEntitlement[];
  grants: BillingGrantSummary[];
  balances: BalanceSummary[];
}

export type BillingUsagePage = BillingPage<BillingUsageRecord>;
export type BillingTimelinePage = BillingPage<BillingTimelineEvent>;
export type BillingHistoryInput = PageInput;
export type BillingOperationLookup = { target: BillingTarget; operationId: string };

/** @aiPurpose Keep customer projections free of execution evidence and request secrets. @aiUsage Map only operations already scoped and authorized by a service. */
export function toBillingUsageRecord(operation: UsageOperation): BillingUsageRecord {
  return {
    operationId: operation.operationId,
    businessOperation: operation.businessOperation,
    resource: operation.target.resource,
    meter: operation.meter,
    upperBound: operation.upperBound,
    actualUsage: operation.actualUsage,
    charges: operation.charges,
    settledCharges: operation.settledCharges,
    state: operation.state,
    createdAt: operation.createdAt,
    updatedAt: operation.updatedAt,
  };
}
